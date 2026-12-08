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
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { useMemo } from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { SpotlightCard } from '.'
import { ClockGlyph } from '../../glyphs'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// What the next card the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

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

// A press with no point on the page, on a button that measures nothing, so
// the ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// The states an action is drawn in, with the event that brings each on.
const STATES: readonly (readonly [
  string,
  'focus' | 'hoverIn' | 'pressIn' | undefined,
  object,
])[] = [
  ['at rest', undefined, {}],
  ['hovered', 'hoverIn', {}],
  ['focused', 'focus', {}],
  ['pressed', 'pressIn', PRESS],
]

const ACTIONS: [string, 'filled' | 'outlined' | 'tonal'][] = [
  ['First action', 'filled'],
  ['Second action', 'tonal'],
  ['Third action', 'outlined'],
]

const { theme: light } = scopeFor('light', {})

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

// A glyph drawn as a square in the colour and size the icon slot hands it,
// so a test reads both off what is drawn.
function Glyph({ testID }: { readonly testID: string }) {
  const { color, size } = useIconStyle()
  const square = useMemo(
    () => ({ backgroundColor: color, height: size, width: size }),
    [color, size],
  )

  return <View style={square} testID={testID} />
}

const ITEM = <Glyph testID="item" />
const CLOCK = <ClockGlyph />
// A title given as an element rather than as text.
const NODE_TITLE = <NativeText>Headline</NativeText>

async function advance(milliseconds = 1000) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function buttonNamed(name: string) {
  return screen.getByRole('button', { name })
}

function cardFill() {
  return String(look(screen.getByTestId('card')).backgroundColor)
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

/** WCAG's contrast ratio, the colour laid over the ground first. */
function contrastOf(colour: unknown, ground: unknown) {
  const opaque = composite(ground, '#ffffff')
  const a = luminanceOf(composite(colour, opaque))
  const b = luminanceOf(opaque)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// The lead disc the item's icon sits in.
function discOf() {
  const disc = screen.getByTestId('item', {
    includeHiddenElements: true,
  }).parent
  if (disc === null) {
    throw new Error('expected the lead disc')
  }
  return disc
}

async function drawn(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
  element: ReactElement = <Sample />,
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      {element}
    </ThemeScope>,
  )
  await advance()
}

// The fill drawn under a node: the nearest opaque background around it,
// translucent ones laid over it on the way.
function fillUnder(node: TestInstance): string {
  const layers: string[] = []
  for (let up = node.parent; up !== null; up = up.parent) {
    const { backgroundColor } = look(up)
    if (
      typeof backgroundColor === 'string' &&
      backgroundColor !== 'transparent'
    ) {
      if (channelsOf(backgroundColor).a === 1) {
        return layers.reduceRight(
          (under, over) => composite(over, under),
          composite(backgroundColor, '#ffffff'),
        )
      }
      layers.push(backgroundColor)
    }
  }
  throw new Error('expected a fill drawn under the node')
}

// What an action's label is drawn on: the card's fill, the action's own fill
// over it, and the state's layer over that where the state draws one.
async function groundOfAction(
  name: string,
  event: 'focus' | 'hoverIn' | 'pressIn' | undefined,
  args: object,
) {
  const button = buttonNamed(name)
  const fill = look(button).backgroundColor
  const ground =
    typeof fill === 'string' && fill !== 'transparent'
      ? composite(fill, cardFill())
      : cardFill()
  if (event === undefined) {
    return ground
  }
  await fireEvent(button, event, args)
  await advance()
  const layer = layerOf(buttonNamed(name))

  return composite(
    withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
    ground,
  )
}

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

// Whether a node is drawn inside a button.
function inButton(node: TestInstance) {
  for (let up = node.parent; up !== null; up = up.parent) {
    if (up.props.role === 'button' || up.props.accessibilityRole === 'button') {
      return true
    }
  }
  return false
}

// The colour an action's label is drawn in, read off the text inside the
// button rather than the hidden measure of it beside it.
function labelColour(name: string) {
  return look(within(buttonNamed(name)).getByText(name)).color
}

// The state layer a pressable draws: the first host under it with a
// background and an opacity of its own.
function layerOf(pressable: TestInstance): TextStyle & ViewStyle {
  const layer = hosts(pressable)
    .map((node) => look(node))
    .find(
      (style) =>
        style.backgroundColor !== undefined && style.opacity !== undefined,
    )
  if (layer === undefined) {
    throw new Error('expected a state layer')
  }
  return layer
}

// A layout event `width` wide.
function layoutOf(width: number) {
  return { nativeEvent: { layout: { height: 0, width, x: 0, y: 0 } } }
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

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

// The main row: the view the title's text sits in, and its parent.
function mainRow() {
  const text = textNamed('Headline').parent
  const main = text?.parent
  if (text == null || main == null) {
    throw new Error('expected the main row')
  }
  return { main: look(main), text: look(text) }
}

// The opacity a fading row is drawn at now.
function opacityOf(text: string) {
  let node: null | TestInstance = textNamed(text)
  for (; node !== null; node = node.parent) {
    const { opacity }: { opacity?: unknown } = getAnimatedStyle(node)
    if (typeof opacity === 'number') {
      return opacity
    }
  }
  throw new Error('expected a fading row')
}

// The text the title's runs are measured in, out of sight, and the view
// across the row it sits in.
function runsMeasure() {
  const text = hosts().find((node) => node.props.onTextLayout !== undefined)
  const row = text?.parent
  if (text === undefined || row == null) {
    throw new Error("expected the title's measure")
  }
  return { row, text }
}

function Sample({
  itemKey,
  ...props
}: {
  readonly itemKey?: string
  readonly onPress?: () => void
}) {
  return (
    <SpotlightCard
      eyebrow="1 of 3"
      icon={ITEM}
      itemKey={itemKey}
      meta="Supporting line"
      status="Late"
      statusIcon={CLOCK}
      testID="card"
      title="Headline"
    >
      <SpotlightCard.Action {...props}>First action</SpotlightCard.Action>
      <SpotlightCard.Action variant="tonal">Second action</SpotlightCard.Action>
      <SpotlightCard.Action variant="outlined">
        Third action
      </SpotlightCard.Action>
    </SpotlightCard>
  )
}

// The text drawn with these words. A title's words are drawn a second time,
// out of sight, where the card measures them, before the title itself.
function textNamed(text: string) {
  const shown = screen
    .getAllByText(text, { includeHiddenElements: true })
    .at(-1)
  if (shown === undefined) {
    throw new Error(`expected ${text}`)
  }
  return shown
}

beforeEach(() => {
  jest.useFakeTimers()
  mockReducedMotion = false
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('SpotlightCard', () => {
  describe('its parts', () => {
    it('draws the spotlight with its corner and padding', async () => {
      await drawn('light', undefined, {})
      const card = look(screen.getByTestId('card'))

      expect(card.backgroundColor).toBe(light.colors.spotlight)
      expect(card.borderRadius).toBe(light.radii.kanso3xl)
      expect(card.padding).toBe(light.spacing.kansoXl)
      expect(card.gap).toBe(light.spacing.kansoLg)
      expect(card.borderWidth).toBeUndefined()
    })

    it('makes the title a heading, read by its words', async () => {
      await drawn('light', undefined, {})

      expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
    })

    it('reads the eyebrow and the status as one stop', async () => {
      await drawn('light', undefined, {})
      const top = screen.getByLabelText('1 of 3, Late')

      expect(top.props.accessible).toBe(true)
      expect(within(top).getByText('1 of 3')).toBeTruthy()
    })

    it('names each action by its label', async () => {
      await drawn('light', undefined, {})

      for (const [name] of ACTIONS) {
        expect(buttonNamed(name)).toBeTruthy()
      }
    })

    it('hides the lead disc from a screen reader, its icon at 28dp', async () => {
      await drawn('light', undefined, {})
      const item = screen.getByTestId('item', { includeHiddenElements: true })
      const disc = item.parent

      expect(look(item).width).toBe(28)
      expect(disc?.props['aria-hidden']).toBe(true)
      expect(disc?.props.importantForAccessibility).toBe('no-hide-descendants')
      expect(look(disc ?? item).width).toBe(light.sizing.kansoAvatarLg)
    })

    it('draws the status as a caution tag', async () => {
      await drawn('light', undefined, {})

      expect(fillUnder(textNamed('Late'))).toBe(light.colors.cautionSoft)
      expect(look(textNamed('Late')).color).toBe(light.colors.onCautionSoft)
    })

    it('puts a status with no eyebrow at the end of its row, as on web', async () => {
      await render(<SpotlightCard status="Late" title="Headline" />)

      expect(look(screen.getByLabelText('Late')).justifyContent).toBe(
        'flex-end',
      )
    })

    it('spreads the eyebrow and the status to either end of their row', async () => {
      await drawn('light', undefined, {})

      expect(look(screen.getByLabelText('1 of 3, Late')).justifyContent).toBe(
        'space-between',
      )
    })

    it('leaves the top row out when there is neither eyebrow nor status', async () => {
      await render(<SpotlightCard testID="card" title="Headline" />)

      expect(screen.getByTestId('card').children).toHaveLength(1)
    })

    it('lets the words wrap rather than cutting them off', async () => {
      await drawn('light', undefined, {})

      for (const text of ['Headline', 'Supporting line', '1 of 3']) {
        expect(textNamed(text).props.numberOfLines).toBeUndefined()
      }
    })

    describe('where a run of the title has no room beside the disc', () => {
      // The card's content is 320dp wide on a phone: the disc and its gap
      // leave the title 250dp of it.
      const ROW = 320

      // Lays the title's measure out: the row, then its widest run, and, on
      // iOS and Android, the lines the runs took.
      async function measured(widest: number, lines?: number) {
        const { row, text } = runsMeasure()
        await fireEvent(row, 'layout', layoutOf(ROW))
        await fireEvent(text, 'layout', layoutOf(widest))
        if (lines !== undefined) {
          await fireEvent(text, 'textLayout', {
            nativeEvent: { lines: Array.from({ length: lines }, () => ({})) },
          })
        }
      }

      it('measures every run on a line of its own, in one text', async () => {
        await drawn(
          'light',
          undefined,
          {},
          <SpotlightCard icon={ITEM} title="Headline that runs on" />,
        )
        const { row, text } = runsMeasure()

        expect(row.children).toHaveLength(1)
        expect(text.props.numberOfLines).toBeUndefined()
        expect(text.props.children).toBe('Headline\nthat\nruns\non')
      })

      it.each([
        ['between Japanese characters', '見出しの行', '見\n出\nし\nの\n行'],
        ['between Hangul syllables', '보조설명줄', '보\n조\n설\n명\n줄'],
        ['never after a slash', 'Read/write', 'Read/write'],
        ['after a hyphen', 'Sign-in line', 'Sign-\nin\nline'],
        ['never at a no-break space', '10\u00A0km', '10\u00A0km'],
        [
          'either side of an em dash',
          'Settings\u2014notifications',
          'Settings\n\u2014\nnotifications',
        ],
        ['at a soft hyphen', 'Head\u00ADline', 'Head-\nline'],
      ])('splits the runs %s', async (_, title, runs) => {
        await drawn(
          'light',
          undefined,
          {},
          <SpotlightCard icon={ITEM} title={title} />,
        )

        expect(runsMeasure().text.props.children).toBe(runs)
      })

      it('never splits a run at a soft hyphen on Android', async () => {
        jest.replaceProperty(Platform, 'OS', 'android')
        await drawn(
          'light',
          undefined,
          {},
          <SpotlightCard icon={ITEM} title={'Head\u00ADline'} />,
        )

        expect(runsMeasure().text.props.children).toBe('Head\u00ADline')
      })

      it('hides the measure from a screen reader, so the title is read once', async () => {
        await drawn('light', undefined, {})

        expect(screen.getAllByText('Headline')).toHaveLength(1)
      })

      it('keeps the title beside the disc where its widest run fits', async () => {
        await drawn('light', undefined, {})
        await measured(250, 1)
        const { main, text } = mainRow()

        expect(main.flexDirection).toBe('row')
        expect(text.alignSelf).toBeUndefined()
        expect(
          textNamed('Headline').props.android_hyphenationFrequency,
        ).toBeUndefined()
      })

      it('gives the title the whole row, with the disc below it', async () => {
        await drawn('light', undefined, {})
        await measured(251, 1)
        const { main, text } = mainRow()

        expect(main.flexDirection).toBe('column-reverse')
        expect(main.alignItems).toBe('flex-start')
        expect(text.alignSelf).toBe('stretch')
        expect(text.flexGrow).toBe(0)
        expect(
          textNamed('Headline').props.android_hyphenationFrequency,
        ).toBeUndefined()
      })

      it('lets Android hyphenate a run the measure had to break', async () => {
        await drawn('light', undefined, {})
        await measured(ROW - 12, 2)

        expect(mainRow().main.flexDirection).toBe('column-reverse')
        expect(textNamed('Headline').props.android_hyphenationFrequency).toBe(
          'normal',
        )
      })

      it('measures nothing for a title that is not text', async () => {
        await render(<SpotlightCard icon={ITEM} title={NODE_TITLE} />)

        expect(
          screen.getAllByText('Headline', { includeHiddenElements: true }),
        ).toHaveLength(1)
      })

      it.each([
        ['', false],
        [' under reduced motion', true],
      ])(
        'draws neither the disc nor the title until the first measure%s',
        async (_, reduced) => {
          mockReducedMotion = reduced
          await drawn('light', undefined, {})

          expect(mainRow().text.opacity).toBe(0)
          expect(look(discOf()).opacity).toBe(0)
          await measured(251, 1)
          expect(mainRow().text.opacity).toBeUndefined()
          expect(look(discOf()).opacity).toBeUndefined()
          expect(mainRow().main.flexDirection).toBe('column-reverse')
        },
      )

      it('draws nothing by the row alone, before the runs are measured', async () => {
        await drawn('light', undefined, {})
        await fireEvent(runsMeasure().row, 'layout', layoutOf(ROW))

        expect(mainRow().text.opacity).toBe(0)
        expect(look(discOf()).opacity).toBe(0)
      })

      it("never lays the next item out by the last one's measure", async () => {
        mockReducedMotion = true
        const view = await render(<Sample itemKey="first" />)
        await measured(251, 1)
        expect(mainRow().main.flexDirection).toBe('column-reverse')
        await view.rerender(<Sample itemKey="second" />)

        expect(mainRow().main.flexDirection).toBe('row')
        expect(mainRow().text.opacity).toBe(0)
      })
    })

    it('lays nothing out by one side alone, so it mirrors right to left', async () => {
      await drawn('light', undefined, {})
      // A style that sets left and right alike reads the same either way
      // round. The card's own views, not Button's inside the actions, whose
      // ripple is placed where the press lands.
      const PAIRS = [
        ['left', 'right'],
        ['marginLeft', 'marginRight'],
        ['paddingLeft', 'paddingRight'],
      ] as const
      const sided = hosts().filter((node) => {
        const style = look(node)
        return (
          !inButton(node) &&
          PAIRS.some(([one, two]) => style[one] !== style[two])
        )
      })

      expect(sided.map((node) => look(node))).toEqual([])
    })

    it('is a region labelled by its title on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await drawn('light', undefined, {})
      const card = screen.getByTestId('card')
      const title = textNamed('Headline')

      expect(card.props.role).toBe('region')
      expect(card.props['aria-labelledby']).toBe(title.props.nativeID)
    })

    it("names the region by the caller's own label on the web", async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(
        <>
          <SpotlightCard aria-label="Label" testID="named" title="Headline" />
          <SpotlightCard
            aria-labelledby="elsewhere"
            testID="labelled"
            title="Headline"
          />
        </>,
      )

      expect(screen.getByTestId('named').props['aria-labelledby']).toBe(
        undefined,
      )
      expect(screen.getByTestId('named').props['aria-label']).toBe('Label')
      expect(screen.getByTestId('labelled').props['aria-labelledby']).toBe(
        'elsewhere',
      )
    })
  })

  describe('its actions', () => {
    it('draws the main action across the card at 56dp, the others at 48dp', async () => {
      await drawn('light', undefined, {})

      const heights = ACTIONS.map(([name]) => look(buttonNamed(name)).minHeight)
      expect(heights).toEqual([56, 48, 48])
    })

    it('puts every target in layout, with no reach past the button', async () => {
      await drawn('light', undefined, {})

      for (const [name] of ACTIONS) {
        expect(buttonNamed(name).props.hitSlop).toBeUndefined()
      }
    })

    it('pads the two-up actions 12dp either side of the label, edge included', async () => {
      await drawn('light', undefined, {})
      const tonal = look(buttonNamed('Second action'))
      const outlined = look(buttonNamed('Third action'))

      expect(tonal.paddingHorizontal).toBe(light.spacing.kansoMd)
      expect(outlined.borderWidth).toBe(1)
      expect(
        Number(outlined.paddingHorizontal) + Number(outlined.borderWidth),
      ).toBe(light.spacing.kansoMd)
    })

    it('presses, and drops a disabled or pending flag handed to it anyway', async () => {
      const onPress = jest.fn()
      const flags = { isDisabled: true, isPending: true } as object
      await render(
        <SpotlightCard title="Headline">
          <SpotlightCard.Action {...flags} onPress={onPress}>
            First action
          </SpotlightCard.Action>
        </SpotlightCard>,
      )
      await fireEvent.press(buttonNamed('First action'))

      expect(onPress).toHaveBeenCalledTimes(1)
      const { accessibilityState } = buttonNamed('First action').props as {
        accessibilityState?: { disabled?: boolean }
      }
      expect(accessibilityState?.disabled).not.toBe(true)
    })
  })

  describe('the next item', () => {
    it('fades the text in over 300ms when the item changes', async () => {
      const view = await render(<Sample itemKey="first" />)
      await advance()
      await view.rerender(<Sample itemKey="second" />)

      expect(opacityOf('Headline')).toBe(0)
      await advance(light.motion.durationMedium2)
      expect(opacityOf('Headline')).toBe(1)
    })

    it('swaps the text at once under reduced motion', async () => {
      mockReducedMotion = true
      const view = await render(<Sample itemKey="first" />)
      await advance()
      await view.rerender(<Sample itemKey="second" />)
      await advance(0)

      expect(opacityOf('Headline')).toBe(1)
    })

    it('keeps the actions mounted, so the one pressed keeps focus', async () => {
      const view = await render(<Sample itemKey="first" />)
      const before = buttonNamed('First action')
      await view.rerender(<Sample itemKey="second" />)

      expect(buttonNamed('First action')).toBe(before)
    })
  })

  describe('under forced colours on the web', () => {
    it('draws a 1dp edge round the card and every action', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const matchMedia = jest.fn(() => ({
        addEventListener: jest.fn(),
        matches: true,
        removeEventListener: jest.fn(),
      }))
      Object.defineProperty(globalThis, 'matchMedia', {
        configurable: true,
        value: matchMedia,
      })
      try {
        await drawn('light', undefined, {})
        await act(async () => {})
        const card = look(screen.getByTestId('card'))

        expect(card.borderColor).toBe(light.colors.ink)
        expect(card.borderWidth).toBe(1)
        expect(card.padding).toBe(light.spacing.kansoXl - 1)
        expect(look(buttonNamed('First action')).borderColor).toBe(
          light.colors.ink,
        )
        expect(look(buttonNamed('Second action')).borderColor).toBe(
          light.colors.ink,
        )
        // The outlined edge is the mode's button text, as on web.
        expect(look(buttonNamed('Third action')).borderColor).toBe('ButtonText')
      } finally {
        Reflect.deleteProperty(globalThis, 'matchMedia')
      }
    })
  })
})

describe.each(SCHEMES)(
  'a SpotlightCard in %s',
  (_name, scheme, product, theme) => {
    const { colors } = scopeFor(scheme, theme, product).theme

    it('draws its fill, title, eyebrow and meta line at 4.5:1', async () => {
      await drawn(scheme, product, theme)

      expect(cardFill()).toBe(colors.spotlight)
      for (const text of ['Headline', 'Supporting line', '1 of 3']) {
        expect(
          contrastOf(look(textNamed(text)).color, fillUnder(textNamed(text))),
        ).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('draws the status at 4.5:1 on its tag', async () => {
      await drawn(scheme, product, theme)

      expect(
        contrastOf(look(textNamed('Late')).color, fillUnder(textNamed('Late'))),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws the item's icon at 3:1 on the lead disc", async () => {
      await drawn(scheme, product, theme)
      const item = screen.getByTestId('item', { includeHiddenElements: true })

      expect(look(item).backgroundColor).toBe(colors.onSpotlightButton)
      expect(
        contrastOf(look(item).backgroundColor, fillUnder(item)),
      ).toBeGreaterThanOrEqual(3)
    })

    describe.each(ACTIONS)('the %s action', (name, variant) => {
      it.each(STATES)(
        'draws its label at 4.5:1 %s',
        async (_state, event, args) => {
          await drawn(scheme, product, theme)
          const ground = await groundOfAction(name, event, args)

          expect(labelColour(name)).toBe(
            variant === 'filled'
              ? colors.onSpotlightButton
              : colors.onSpotlight,
          )
          expect(contrastOf(labelColour(name), ground)).toBeGreaterThanOrEqual(
            4.5,
          )
        },
      )

      it('rings it at 3:1 against the card when focused', async () => {
        await drawn(scheme, product, theme)
        await fireEvent(buttonNamed(name), 'focus', {})
        await advance()
        const ring = look(buttonNamed(name)).outlineColor

        expect(ring).toBe(colors.onSpotlight)
        expect(contrastOf(ring, cardFill())).toBeGreaterThanOrEqual(3)
      })
    })

    it('draws the outlined edge at 3:1 against the card', async () => {
      await drawn(scheme, product, theme)
      const edge = look(buttonNamed('Third action')).borderColor

      expect(edge).toBe(colors.spotlightLine)
      expect(contrastOf(edge, cardFill())).toBeGreaterThanOrEqual(3)
    })
  },
)
