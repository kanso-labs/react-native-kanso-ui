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
import { StyleSheet } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { ProductTheme, Scheme } from '../tokens/defaults'

import { ThemeScope } from '../theme-scope'
import { scopeFor } from '../theme/scope'
import { demoProductThemes } from '../theming/themes'
import { Checkbox } from './checkbox'
import { CheckboxGroup } from './checkbox-group'
import { Chip } from './chip'
import { ChipGroup } from './chip-group'
import { Radio, RadioGroup } from './radio-group'
import { SegmentedControl } from './segmented-control'
import { Slider } from './slider'
import { Switch } from './switch'

// The selection family's move to Kanso, across the family: the pairs it draws
// in every scheme the library is shown in, an off switch's handle under its
// state layer included, the two cues every selected state carries, the
// accent rule under a product theme, and the deprecated props. Each
// component's own suite pins the rest, and the widths, which need layout, are
// pinned in Chromium by src/components/selection-width.browser.test.tsx.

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

// Long enough for every ease the family runs, the handle's spring the
// longest of them.
const SETTLE = 1000

// Hoisted so each is one stable array per render, which is what react-perf's
// no-new-array-as-prop is after.
const FIRST = ['first']
const RANGE = [20, 60]

// A handler that does nothing, for an event's own methods.
function noop() {}

// Anything at all, since a slider no longer draws its icon.
const ICON = <Checkbox aria-label="Label" />

const SEGMENTS = (
  <>
    <SegmentedControl.Segment id="first">First item</SegmentedControl.Segment>
    <SegmentedControl.Segment id="second">Second item</SegmentedControl.Segment>
  </>
)

/** An `rgba()` colour's channels, or a `#rrggbb` or `#rrggbbaa` one's. */
type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

async function advance(milliseconds = SETTLE) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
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
    return {
      a: Number(a),
      b: Number(b),
      g: Number(g),
      r: Number(r),
    }
  }
  throw new Error(`expected an rgba() or #rrggbb colour, got ${colour}`)
}

/**
 * A colour laid over an opaque ground at its own alpha times `opacity`, as
 * the opaque colour the reader sees.
 */
function composite(colour: unknown, ground: unknown, opacity = 1): string {
  const top = channelsOf(colour)
  const under = channelsOf(ground)
  const alpha = top.a * opacity
  const mix = (one: number, two: number) =>
    Math.round(one * alpha + two * (1 - alpha))
      .toString(16)
      .padStart(2, '0')

  return `#${mix(top.r, under.r)}${mix(top.g, under.g)}${mix(top.b, under.b)}`
}

/**
 * WCAG's contrast ratio between two colours, each laid over the page first if
 * it is not opaque.
 */
function contrastOf(one: unknown, two: unknown, page: string) {
  const a = luminanceOf(composite(one, page))
  const b = luminanceOf(composite(two, page))

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// Renders an element in the scheme and lets its eases run.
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

// Every host view and text under the root, in the order they are drawn.
function hosts(): TestInstance[] {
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
  if (screen.root !== null) {
    walk(screen.root)
  }
  return found
}

// The lifted surface under the chosen segment: the one drawn, of the
// containers a set keeps ready under every segment.
function liftedOf() {
  return hosts().filter((node) => {
    const style = look(node)
    return style.boxShadow !== undefined && style.opacity !== 0
  })
}

// A view's style as it stands: its own, with what Reanimated drives over it.
function look(node: TestInstance): TextStyle & ViewStyle {
  const own = styleOf(node)
  let animated: object = {}
  try {
    animated = getAnimatedStyle(node)
  } catch {
    // Not a view Reanimated drives.
  }
  return { ...own, ...animated }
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

// The glyph paths drawn under the root: a check, a dash or a close.
function paths() {
  return hosts().filter((node) => node.type === 'RNSVGPath').length
}

// A radio's ring, the first view drawn 20dp across, and its dot's transform.
function ringAndDot() {
  const ring = hosts().find((node) => {
    const style = look(node)
    return style.width === 20 && style.height === 20
  })
  if (ring === undefined) {
    throw new Error('expected a ring')
  }
  const dot = hosts().find((node) => {
    const style = look(node)
    return style.width === 10 && style.height === 10
  })
  if (dot === undefined) {
    throw new Error('expected a dot')
  }
  return { dot: look(dot).transform, ring: look(ring).borderColor }
}

// The one view drawn at a size, `width` by `height`.
function sized(width: number, height = width): TestInstance {
  const found = hosts().filter((node) => {
    const style = look(node)
    return style.width === width && style.height === height
  })
  const first = found.at(0)
  if (found.length !== 1 || first === undefined) {
    throw new Error(
      `expected one view ${String(width)} by ${String(height)}, found ${String(found.length)}`,
    )
  }
  return first
}

// A slider's 6dp track, and the accent part inside it.
function sliderParts() {
  const track = hosts().find((node) => look(node).height === 6)
  const filled = track?.children.at(0)
  return {
    filled: filled === undefined ? undefined : view(filled),
    track,
  }
}

// What a host view is styled with, as Testing Library hands its props.
function styleOf(element: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The parts of a switch, from its row in, as the Switch suite reads them:
// the track, the state layer round the handle, and the handle.
function switchParts() {
  const control = view(screen.getByRole('switch').children.at(0))
  const area = view(control.children.at(0))
  const track = view(area.children.at(0))
  const seat = view(track.children.at(0))
  const disc = view(seat.children.at(0))
  const surface = view(disc.children.at(0))
  return {
    handle: view(seat.children.at(1)),
    layer: view(surface.children.at(0)),
    track,
  }
}

// A switch's track fill, and the width its handle is drawn at: its laid out
// width by its scale.
function switchState() {
  const { handle, track } = switchParts()
  const { transform, width } = look(handle)
  const first: unknown = Array.isArray(transform) ? transform.at(0) : undefined
  const scale =
    typeof first === 'object' &&
    first !== null &&
    'scale' in first &&
    typeof first.scale === 'number'
      ? first.scale
      : 1
  return {
    fill: look(track).backgroundColor,
    size: typeof width === 'number' ? Math.round(width * scale) : width,
  }
}

// A text's colour, a slider's head row included, which is hidden from a
// screen reader since its thumbs say the same.
function textColour(text: string) {
  return look(
    screen.queryByText(text) ??
      screen.getByText(text, { includeHiddenElements: true }),
  ).color
}

// The segmented control's track.
function trackOf() {
  const track = hosts().find((node) => node.props.role === 'radiogroup')
  if (track === undefined) {
    throw new Error('expected a track')
  }
  return look(track)
}

// A child that has to be a view.
function view(node: string | TestNode | undefined) {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)(
  'the selection family in %s',
  (_name, scheme, product) => {
    const { colors } = scopeFor(scheme, {}, product).theme
    const page = colors.paper

    describe('text, 4.5:1 against what it sits on', () => {
      it("draws a control's label on the page", async () => {
        await drawn(scheme, product, <Checkbox>Label</Checkbox>)

        expect(
          contrastOf(textColour('Label'), page, page),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it.each([
        [
          'CheckboxGroup',
          <CheckboxGroup key="checkbox" label="Label">
            <Checkbox value="first">First item</Checkbox>
          </CheckboxGroup>,
        ],
        [
          'RadioGroup',
          <RadioGroup key="radio" label="Label">
            <Radio value="first">First item</Radio>
          </RadioGroup>,
        ],
        [
          'ChipGroup',
          <ChipGroup key="chip" label="Label">
            <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
          </ChipGroup>,
        ],
        ['Slider', <Slider defaultValue={40} key="slider" label="Label" />],
      ])("draws %s's legend on the page", async (_case, element) => {
        await drawn(scheme, product, element)

        expect(
          contrastOf(textColour('Label'), page, page),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it.each([
        ['unselected', false],
        ['selected', true],
      ])('draws a chip label, %s, on its pill', async (_case, selected) => {
        await drawn(
          scheme,
          product,
          <Chip defaultSelected={selected} testID="chip">
            Label
          </Chip>,
        )
        const fill = composite(
          look(screen.getByTestId('chip')).backgroundColor,
          page,
        )

        expect(
          contrastOf(textColour('Label'), fill, page),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it('draws a segment label on the track and on the lifted segment', async () => {
        await drawn(
          scheme,
          product,
          <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
            {SEGMENTS}
          </SegmentedControl>,
        )
        const track = trackOf().backgroundColor
        const lifted = liftedOf().at(0)

        expect(lifted).toBeDefined()
        expect(
          contrastOf(textColour('Second item'), track, page),
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastOf(
            textColour('First item'),
            lifted === undefined ? undefined : look(lifted).backgroundColor,
            page,
          ),
        ).toBeGreaterThanOrEqual(4.5)
      })

      // The thinnest text pair the family draws: `ink-muted` on the sunken
      // track under `ink` at Kanso's 12% is 4.62:1 in light, 4.60 once
      // composited to 8-bit channels as here, so a small token change would
      // take it under 4.5 with nothing else failing.
      it.each([
        ['hovered', 'hoverIn', {}],
        ['focused', 'focus', {}],
        // A press with no point on the page is a key's, which draws the flat
        // pressed layer while the key is held. A segment ripples, so it
        // measures itself for the ripple the release draws.
        [
          'pressed',
          'pressIn',
          { currentTarget: { measure: noop }, nativeEvent: {} },
        ],
      ])(
        'draws a segment label on its %s layer',
        async (_case, event, data) => {
          await drawn(
            scheme,
            product,
            <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
              {SEGMENTS}
            </SegmentedControl>,
          )
          const segment = screen.getByRole('radio', { name: 'Second item' })
          await fireEvent(segment, event, data)
          await advance()
          const layer = look(view(view(segment.children.at(1)).children.at(0)))
          const opacity = typeof layer.opacity === 'number' ? layer.opacity : 1
          const ground = composite(
            layer.backgroundColor,
            composite(trackOf().backgroundColor, page),
            opacity,
          )

          // A layer that is not drawn would leave the rest state, which the
          // case above already reads.
          expect(opacity).toBeGreaterThan(0)
          expect(
            contrastOf(textColour('Second item'), ground, page),
          ).toBeGreaterThanOrEqual(4.5)
        },
      )

      it("draws a slider's value on the page", async () => {
        await drawn(scheme, product, <Slider defaultValue={40} label="Label" />)

        expect(contrastOf(textColour('40'), page, page)).toBeGreaterThanOrEqual(
          4.5,
        )
      })
    })

    describe('boundaries and indicators, 3:1 against what is around them', () => {
      it.each([
        ['empty', false],
        ['checked', true],
      ])("draws an %s checkbox's box", async (_case, selected) => {
        await drawn(
          scheme,
          product,
          <Checkbox defaultSelected={selected}>Label</Checkbox>,
        )
        const box = look(sized(20))
        const mark = selected ? box.backgroundColor : box.borderColor

        expect(contrastOf(mark, page, page)).toBeGreaterThanOrEqual(3)
      })

      it.each([
        ['empty', 'second'],
        ['chosen', 'first'],
      ])("draws a %s radio's ring", async (_case, value) => {
        await drawn(
          scheme,
          product,
          <RadioGroup defaultValue={value} label="Legend">
            <Radio value="first">Label</Radio>
            <Radio value="second">Second item</Radio>
          </RadioGroup>,
        )
        expect(
          contrastOf(ringAndDot().ring, page, page),
        ).toBeGreaterThanOrEqual(3)
      })

      it("draws a switch's track and handle, off and on", async () => {
        await drawn(scheme, product, <Switch>Label</Switch>)
        const off = switchParts()

        expect(
          contrastOf(look(off.track).borderColor, page, page),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(
            look(off.handle).backgroundColor,
            look(off.track).backgroundColor,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)

        await screen.unmount()
        await drawn(scheme, product, <Switch defaultSelected>Label</Switch>)
        const on = switchParts()

        expect(
          contrastOf(look(on.track).backgroundColor, page, page),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(
            look(on.handle).backgroundColor,
            look(on.track).backgroundColor,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)
      })

      // The 40dp state layer is centred on the handle and drawn over the
      // track, so what the handle of a switch that is off stands against
      // while hovered, focused or pressed is the track with the layer laid
      // over it.
      it.each([
        ['hovered', 'hoverIn', {}],
        ['focused', 'focus', {}],
        // A press with no point on the page is a key's, which draws the flat
        // pressed layer rather than a ripple.
        ['pressed', 'pressIn', { nativeEvent: {} }],
      ])(
        "draws an off switch's handle on its %s layer",
        async (_case, event, data) => {
          await drawn(scheme, product, <Switch>Label</Switch>)
          await fireEvent(screen.getByRole('switch'), event, data)
          await advance()
          const { handle, layer, track } = switchParts()
          const drawnLayer = look(layer)
          const opacity =
            typeof drawnLayer.opacity === 'number' ? drawnLayer.opacity : 1
          const ground = composite(
            drawnLayer.backgroundColor,
            composite(look(track).backgroundColor, page),
            opacity,
          )

          // A layer that is not drawn would leave the rest state, which this
          // test is not about.
          expect(opacity).toBeGreaterThan(0)
          expect(
            contrastOf(look(handle).backgroundColor, ground, page),
          ).toBeGreaterThanOrEqual(3)
        },
      )

      it.each([
        ['unselected', false],
        ['selected', true],
      ])("draws a chip's %s boundary", async (_case, selected) => {
        await drawn(
          scheme,
          product,
          <Chip defaultSelected={selected} testID="chip">
            Label
          </Chip>,
        )
        const pill = look(screen.getByTestId('chip'))

        expect(
          contrastOf(
            selected ? pill.backgroundColor : pill.borderColor,
            page,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)
      })

      it("draws the chosen segment's edge on the track", async () => {
        await drawn(
          scheme,
          product,
          <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
            {SEGMENTS}
          </SegmentedControl>,
        )
        const track = trackOf().backgroundColor
        const lifted = liftedOf().at(0)

        expect(
          contrastOf(
            lifted === undefined ? undefined : look(lifted).borderColor,
            track,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)
      })

      it("draws a slider's filled track and thumb", async () => {
        await drawn(scheme, product, <Slider defaultValue={40} label="Label" />)
        const { filled, track } = sliderParts()
        const thumb = look(sized(24))

        expect(track).toBeDefined()
        expect(filled).toBeDefined()
        expect(
          contrastOf(
            filled === undefined ? undefined : look(filled).backgroundColor,
            page,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(thumb.backgroundColor, page, page),
        ).toBeGreaterThanOrEqual(3)
      })

      it("draws Kanso's focus ring", async () => {
        await drawn(scheme, product, <Checkbox>Label</Checkbox>)
        await fireEvent(screen.getByRole('checkbox'), 'focus')
        const ring = hosts().find(
          (node) => look(node).outlineColor !== undefined,
        )

        expect(ring).toBeDefined()
        expect(
          contrastOf(
            ring === undefined ? undefined : look(ring).outlineColor,
            page,
            page,
          ),
        ).toBeGreaterThanOrEqual(3)
      })
    })
  },
)

// A product's accent reaches a slider's filled track and nothing else in the
// family: a selected or checked control is ink in every product.
describe.each(['light', 'dark'] as const)(
  'the accent under a product theme in %s',
  (scheme) => {
    const { colors } = scopeFor(scheme, {}, PRODUCT).theme

    it('has an accent apart from ink, which the rest of this suite relies on', () => {
      expect(colors.accent).not.toBe(colors.ink)
    })

    it.each([
      [
        'a checked box',
        <Checkbox defaultSelected key="box">
          Label
        </Checkbox>,
        () => look(sized(20)).backgroundColor,
      ],
      [
        'a switch that is on',
        <Switch defaultSelected key="switch">
          Label
        </Switch>,
        () => look(switchParts().track).backgroundColor,
      ],
      [
        'a selected chip',
        <Chip defaultSelected key="chip" testID="chip">
          Label
        </Chip>,
        () => look(screen.getByTestId('chip')).backgroundColor,
      ],
    ])('keeps %s ink', async (_case, element, fill) => {
      await drawn(scheme, PRODUCT, element)

      expect(composite(fill(), colors.paper)).toBe(
        composite(colors.ink, colors.paper),
      )
    })

    it("fills a slider's track with the accent", async () => {
      await drawn(scheme, PRODUCT, <Slider defaultValue={40} label="Label" />)
      const { filled } = sliderParts()

      expect(
        composite(
          filled === undefined ? undefined : look(filled).backgroundColor,
          colors.paper,
        ),
      ).toBe(composite(colors.accent, colors.paper))
    })
  },
)

// Every selected, checked or chosen state says so twice, one of the two a
// shape or a weight rather than a colour, so it reads in greyscale.
describe('the selection family’s two cues', () => {
  it('checks a box with its fill and its tick', async () => {
    await drawn('light', undefined, <Checkbox>Label</Checkbox>)
    const empty = { fill: look(sized(20)).backgroundColor, marks: paths() }
    await screen.unmount()
    await drawn('light', undefined, <Checkbox defaultSelected>Label</Checkbox>)

    expect(look(sized(20)).backgroundColor).not.toBe(empty.fill)
    expect(paths()).toBeGreaterThan(empty.marks)
  })

  it('chooses a radio with its ring and its dot', async () => {
    await drawn(
      'light',
      undefined,
      <RadioGroup label="Legend">
        <Radio value="first">Label</Radio>
      </RadioGroup>,
    )
    const empty = ringAndDot()
    await screen.unmount()
    await drawn(
      'light',
      undefined,
      <RadioGroup defaultValue="first" label="Legend">
        <Radio value="first">Label</Radio>
      </RadioGroup>,
    )
    const chosen = ringAndDot()

    expect(chosen.ring).not.toBe(empty.ring)
    expect(chosen.dot).not.toEqual(empty.dot)
  })

  it('turns a switch on with its track and its handle', async () => {
    await drawn('light', undefined, <Switch>Label</Switch>)
    const off = switchState()
    await screen.unmount()
    await drawn('light', undefined, <Switch defaultSelected>Label</Switch>)
    const on = switchState()

    expect(on.fill).not.toBe(off.fill)
    expect(off.size).toBe(16)
    expect(on.size).toBe(22)
  })

  it('selects a chip with its fill and its check', async () => {
    await drawn('light', undefined, <Chip testID="chip">Label</Chip>)
    const unselected = {
      fill: look(screen.getByTestId('chip')).backgroundColor,
      marks: paths(),
    }
    await screen.unmount()
    await drawn(
      'light',
      undefined,
      <Chip defaultSelected testID="chip">
        Label
      </Chip>,
    )

    expect(look(screen.getByTestId('chip')).backgroundColor).not.toBe(
      unselected.fill,
    )
    expect(paths()).toBeGreaterThan(unselected.marks)
  })

  it('chooses a segment with a lifted surface and a heavier label', async () => {
    await drawn(
      'light',
      undefined,
      <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
        {SEGMENTS}
      </SegmentedControl>,
    )
    const chosen = look(screen.getByText('First item'))
    const other = look(screen.getByText('Second item'))
    const lifted = liftedOf()

    expect(lifted).toHaveLength(1)
    expect(Number(chosen.fontWeight)).toBeGreaterThan(Number(other.fontWeight))
    expect(chosen.color).not.toBe(other.color)
  })
})

// A selection moves nothing: a label keeps its width as it turns heavier,
// held by a copy at the heavier weight that a screen reader never reads.
describe('the selection family’s hidden copies', () => {
  it('holds a segment label at the chosen weight, hidden from a screen reader', async () => {
    await drawn(
      'light',
      undefined,
      <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
        {SEGMENTS}
      </SegmentedControl>,
    )
    const copies = screen.getAllByText('Second item', {
      includeHiddenElements: true,
    })
    const chosen = Number(look(screen.getByText('First item')).fontWeight)

    // The label read and seen, the copy under it, and the one the set
    // measures off screen, the last two at the chosen weight.
    expect(copies).toHaveLength(3)
    expect(screen.getAllByText('Second item')).toHaveLength(1)
    expect(
      copies.filter((each) => Number(look(each).fontWeight) === chosen),
    ).toHaveLength(2)
    expect(screen.getByRole('radio', { name: 'Second item' })).toBeTruthy()
  })

  it('names a segment by its label once', async () => {
    await drawn(
      'light',
      undefined,
      <SegmentedControl aria-label="Label">{SEGMENTS}</SegmentedControl>,
    )

    expect(
      screen
        .getAllByRole('radio')
        .map((each): unknown => each.props.accessibilityLabel),
    ).toEqual(['First item', 'Second item'])
  })
})

// What Kanso drops keeps working, and says so once in development.
describe('the selection family’s deprecations', () => {
  it.each([
    [
      "RadioGroup's horizontal orientation",
      <RadioGroup key="radio" label="Label" orientation="horizontal">
        <Radio value="first">First item</Radio>
      </RadioGroup>,
      'orientation="horizontal"',
    ],
    [
      "Chip's elevated",
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <Chip elevated key="elevated">
        Label
      </Chip>,
      'elevated',
    ],
    [
      'the suggestion chip',
      <Chip key="suggestion" variant="suggestion">
        Label
      </Chip>,
      'variant="suggestion"',
    ],
    [
      "SegmentedControl's check",
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <SegmentedControl aria-label="Label" key="segments" showSelectedIcon>
        {SEGMENTS}
      </SegmentedControl>,
      'showSelectedIcon',
    ],
    [
      "Slider's sizes",
      <Slider defaultValue={40} key="size" label="Label" size="md" />,
      'size="md"',
    ],
    [
      "Slider's icon",
      <Slider
        defaultValue={40}
        // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
        icon={ICON}
        key="icon"
        label="Label"
      />,
      'icon',
    ],
  ])('warns about %s and still draws', async (_case, element, prop) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await drawn('light', undefined, element)

    expect(screen.root?.children.length).toBeGreaterThan(0)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`${prop} is deprecated`),
    )
  })

  it('warns once for each component and prop', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await drawn(
      'light',
      undefined,
      <>
        <Slider defaultValue={40} label="Label" size="sm" />
        <Slider defaultValue={40} label="Label" size="sm" />
      </>,
    )

    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('draws a range at the one size without a warning', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await drawn(
      'light',
      undefined,
      <Slider defaultValue={RANGE} label="Label" size="xs" />,
    )

    expect(warn).not.toHaveBeenCalled()
  })

  it('warns nothing outside a development build', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const dev = __DEV__
    Reflect.set(globalThis, '__DEV__', false)
    try {
      // A size no other test here has warned about, so a once-only warning
      // already spent cannot pass this for it.
      await drawn(
        'light',
        undefined,
        <Slider defaultValue={40} label="Label" size="lg" />,
      )
    } finally {
      Reflect.set(globalThis, '__DEV__', dev)
    }

    expect(warn).not.toHaveBeenCalled()
  })
})
