import type { ComponentRef, ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { Platform, StyleSheet, View } from 'react-native'

import type { TagProps, TagTone } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Tag } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { scopeFor, useTheme } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { nativeWeight } from '../../typography/roles'

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, spacing, typography } = theme

const CALL_SITE = { marginTop: 4 }

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes, each the `--kui-*` map the Storybook draws.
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
    ([name, { theme: map }]) =>
      [`the ${name} demo scheme`, 'light', undefined, map] as const,
  ),
]

// Each tone's fill and the colour its words and icon are drawn in, Kanso's
// pairs as web's Tag draws them.
const TONES: readonly (readonly [TagTone, string, string])[] = [
  ['accent', colors.accent, colors.onAccent],
  ['accent-soft', colors.accentSoft, colors.onAccentSoft],
  ['caution', colors.cautionSoft, colors.onCautionSoft],
  ['critical', colors.criticalSoft, colors.onCriticalSoft],
  ['negative', colors.negativeSoft, colors.onNegativeSoft],
  ['neutral', colors.container, colors.ink],
  ['positive', colors.positiveSoft, colors.onPositiveSoft],
]

const DRAWN_TONES = TONES.map(([tone]) => tone)

// Draws what the slot it sits in hands an icon, as an icon of the app's own
// reads it.
function Probe() {
  const { color, size } = useIconStyle()

  return <View testID="probe" {...{ color, size }} />
}

const PROBE = <Probe />

// The two grounds a tag is drawn on: the page, and a surface such as a card.
const GROUNDS = ['paper', 'kansoSurface'] as const

// A view filled with one of the scope's grounds, as a page or a card is, so a
// test reads the colour under the tag off what is drawn.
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

afterEach(() => {
  jest.restoreAllMocks()
})

// What the tag holds, by host type: `Text` for each label, and whatever an
// icon draws for an icon.
function contents() {
  return tag().children.map((child) =>
    typeof child === 'string' ? child : child.type,
  )
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(one: unknown, two: unknown) {
  const a = luminanceOf(one)
  const b = luminanceOf(two)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// A fill, built by a call rather than written inline, which is what
// react-perf's jsx-no-new-object-as-prop is after.
function fillOf(backgroundColor: string): ViewStyle {
  return { backgroundColor }
}

function labels() {
  return tag().children.flatMap((child) =>
    typeof child !== 'string' && child.type === 'Text'
      ? [String(child.props.children)]
      : [],
  )
}

function luminanceOf(colour: unknown) {
  const hex =
    typeof colour === 'string'
      ? /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
      : null
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${String(colour)}`)
  }
  const [lr = 0, lg = 0, lb = 0] = hex
    .slice(1)
    .map((part) => Number.parseInt(part, 16) / 255)
    .map((channel) =>
      channel <= 0.039_28
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    )

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

async function setup(props: Partial<TagProps> = {}) {
  return render(
    <Tag testID="tag" {...props}>
      {props.children ?? 'Label'}
    </Tag>,
  )
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function tag() {
  return screen.getByTestId('tag')
}

describe('Tag', () => {
  it('draws its words as text', async () => {
    await setup()

    expect(screen.getByText('Label')).toBeTruthy()
  })

  // A tag states something and is never the thing you press, so it carries
  // no role a screen reader would announce as a control, and its words are
  // read where it sits.
  it('takes no role and no press', async () => {
    await setup()

    expect(tag().props.role).toBeUndefined()
    expect(tag().props.accessibilityRole).toBeUndefined()
    expect(tag().props.onPress).toBeUndefined()
    expect(tag().props.accessible).toBeUndefined()
  })

  it('puts the style, ref and testID on its view', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await setup({ ref, style: CALL_SITE })

    expect(styleOf(tag())).toMatchObject(CALL_SITE)
    expect(typeof ref.current?.measure).toBe('function')
  })

  it('applies a style over its own', async () => {
    await setup({ style: { borderRadius: 0 } })

    expect(styleOf(tag()).borderRadius).toBe(0)
  })
})

describe('the pill', () => {
  // 5dp above and below a 16dp line makes the 26dp, and keeps 5dp around
  // words that wrap.
  it("is Kanso's 26dp pill, 10dp either side and 5dp above and below", async () => {
    await setup()

    expect(styleOf(tag())).toMatchObject({
      alignItems: 'center',
      borderRadius: radii.kansoPill,
      flexDirection: 'row',
      gap: spacing.kansoXs,
      minHeight: 26,
      paddingHorizontal: 10,
      paddingVertical: 5,
    })
    expect(styleOf(tag()).borderWidth).toBeUndefined()
  })

  // A tag labels something else, so a row short of room gives way somewhere
  // other than the tag, and a tag never runs past what holds it.
  it('never shrinks, and is never wider than what holds it', async () => {
    await setup()

    expect(styleOf(tag())).toMatchObject({ flexShrink: 0, maxWidth: '100%' })
  })

  it('is neutral by default', async () => {
    await setup()

    expect(styleOf(tag()).backgroundColor).toBe(colors.container)
    expect(styleOf(screen.getByText('Label')).color).toBe(colors.ink)
  })

  it.each(TONES)('draws %s in its pair', async (tone, fill, content) => {
    await setup({ tone })

    expect(styleOf(tag()).backgroundColor).toBe(fill)
    expect(styleOf(screen.getByText('Label')).color).toBe(content)
  })
})

describe.each(SCHEMES)('a tag in %s', (_name, scheme, product, map) => {
  // Read off what is drawn: the words' colour against the pill's fill, which
  // is the only thing under them, since a tag has no state layer.
  it.each(DRAWN_TONES)(
    'holds its words at 4.5:1 on its fill, %s',
    async (tone) => {
      await render(
        <ThemeScope productTheme={product} scheme={scheme} theme={map}>
          <Tag testID="tag" tone={tone}>
            Label
          </Tag>
        </ThemeScope>,
      )

      expect(
        contrastOf(
          styleOf(screen.getByText('Label')).color,
          styleOf(tag()).backgroundColor,
        ),
      ).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe('a dashed tag', () => {
  // An outline and no fill: the tone's container is replaced, so whatever the
  // tag sits on shows through.
  it('draws a 1dp dashed border in the outline role, and no fill', async () => {
    await setup({ variant: 'dashed' })

    expect(styleOf(tag())).toMatchObject({
      backgroundColor: 'transparent',
      borderColor: colors.outline,
      borderStyle: 'dashed',
      borderWidth: 1,
    })
  })

  it('draws its words and its icon in ink', async () => {
    await setup({ icon: PROBE, variant: 'dashed' })

    expect(styleOf(screen.getByText('Label')).color).toBe(colors.ink)
    expect(
      screen.getByTestId('probe', { includeHiddenElements: true }).props,
    ).toMatchObject({ color: colors.ink, size: sizing.kansoIconSm })
  })

  // The border comes out of the padding, so the words sit where a filled
  // tag's do and the two are the same size with the same words.
  it("gives its border's width back out of the padding", async () => {
    await setup({ variant: 'dashed' })

    expect(styleOf(tag())).toMatchObject({
      borderRadius: radii.kansoPill,
      minHeight: 26,
      paddingHorizontal: 9,
      paddingVertical: 4,
    })
  })

  // Yoga counts the border inside the height, so a line of `t-caption`
  // between the border and padding at each end is still Kanso's 26dp.
  it('keeps one line at 26dp with its border', async () => {
    await setup({ variant: 'dashed' })
    const { borderWidth, paddingVertical } = styleOf(tag())
    const { lineHeight } = styleOf(screen.getByText('Label'))

    expect(
      Number(lineHeight) + 2 * (Number(paddingVertical) + Number(borderWidth)),
    ).toBe(26)
  })

  it('takes no role and no press', async () => {
    await setup({ variant: 'dashed' })

    expect(tag().props.role).toBeUndefined()
    expect(tag().props.accessibilityRole).toBeUndefined()
    expect(tag().props.accessible).toBeUndefined()
  })

  it('hides its icon from a screen reader, which reads the words alone', async () => {
    await setup({ icon: PROBE, variant: 'dashed' })

    expect(screen.queryByTestId('probe')).toBeNull()
    expect(screen.getByText('Label')).toBeTruthy()
  })

  it('does not warn', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await setup({ variant: 'dashed' })

    expect(warn).not.toHaveBeenCalled()
  })

  // It reads by its outline and glyph, not by colour, so the types refuse a
  // tone on it.
  it('takes the neutral tone alone, and draws any other in ink', async () => {
    await setup({ tone: 'neutral', variant: 'dashed' })
    // @ts-expect-error -- a dashed tag takes the neutral tone alone
    await setup({ icon: PROBE, tone: 'caution', variant: 'dashed' })

    expect(styleOf(tag())).toMatchObject({
      backgroundColor: 'transparent',
      borderStyle: 'dashed',
    })
    expect(styleOf(screen.getByText('Label')).color).toBe(colors.ink)
    expect(
      screen.getByTestId('probe', { includeHiddenElements: true }).props,
    ).toMatchObject({ color: colors.ink })
  })
})

describe.each(SCHEMES)('a dashed tag in %s', (_name, scheme, product, map) => {
  // Read off what is drawn: the dashed tag has no fill, so its words and its
  // border are read against the ground it sits on, the page or a surface.
  // The border is checked to be the 1dp dashed one first, so the test fails
  // when the dashed style is missing rather than reading the filled tag.
  it.each(GROUNDS)(
    'holds its words at 4.5:1 and its border at 3:1 on %s',
    async (ground) => {
      await render(
        <ThemeScope productTheme={product} scheme={scheme} theme={map}>
          <Ground ground={ground}>
            <Tag testID="tag" variant="dashed">
              Label
            </Tag>
          </Ground>
        </ThemeScope>,
      )
      const under = styleOf(screen.getByTestId('ground')).backgroundColor
      const drawn = styleOf(tag())

      expect(drawn).toMatchObject({
        backgroundColor: 'transparent',
        borderStyle: 'dashed',
        borderWidth: 1,
      })
      expect(
        contrastOf(styleOf(screen.getByText('Label')).color, under),
      ).toBeGreaterThanOrEqual(4.5)
      expect(contrastOf(drawn.borderColor, under)).toBeGreaterThanOrEqual(3)
    },
  )
})

describe('the words', () => {
  it('are 12/16 at weight 700, in tabular figures', async () => {
    await setup()

    expect(styleOf(screen.getByText('Label'))).toMatchObject({
      fontSize: typography.tCaptionSize,
      fontVariant: ['tabular-nums'],
      fontWeight: nativeWeight(typography.weightBold),
      letterSpacing: 0,
      lineHeight: typography.tCaptionLineHeight,
    })
  })

  // Web keeps them on one line whatever happens. A device's text size can
  // make a tag wider than a phone's column, and then the words wrap inside
  // the pill rather than being cut off.
  it('are never cut off, and give way inside the pill', async () => {
    await setup()

    const label = screen.getByText('Label')

    expect(label.props.numberOfLines).toBeUndefined()
    expect(styleOf(label).flexShrink).toBe(1)
  })

  // A number and the words around it are one label, so they are read and
  // laid out as one run rather than as three.
  it('join a run of strings and numbers into one text', async () => {
    await setup({ children: [3, ' of ', 12n] })

    expect(contents()).toEqual(['Text'])
    expect(labels()).toEqual(['3 of 12'])
  })

  it('draw a number on its own', async () => {
    await setup({ children: 7 })

    expect(labels()).toEqual(['7'])
  })

  it('draw nothing for an empty tag', async () => {
    await setup({ children: [null, false] })

    expect(contents()).toEqual([])
  })
})

describe('the icon', () => {
  it('is drawn before the words, hidden from a screen reader', async () => {
    await setup({ icon: PROBE })

    const slot = tag().children.at(0)
    if (slot === undefined || typeof slot === 'string') {
      throw new TypeError('expected the icon slot')
    }

    expect(contents()).toEqual(['View', 'Text'])
    expect(slot.props).toMatchObject({
      accessibilityElementsHidden: true,
      'aria-hidden': true,
      importantForAccessibility: 'no-hide-descendants',
    })
    expect(screen.queryByTestId('probe')).toBeNull()
    expect(
      screen.getByTestId('probe', { includeHiddenElements: true }),
    ).toBeTruthy()
  })

  // Tucked into the padding at the start edge, which a right-to-left layout
  // puts on the right.
  it('is tucked 2dp into the padding at the start edge', async () => {
    await setup({ icon: PROBE })

    const slot = tag().children.at(0)
    if (slot === undefined || typeof slot === 'string') {
      throw new TypeError('expected the icon slot')
    }

    expect(styleOf(slot)).toMatchObject({ marginStart: -2 })
  })

  // Kanso's small icon square, as web's 16 by 16 box, so an icon that sets no
  // size of its own from the tag still lines up on the words.
  it("holds the icon in Kanso's 16dp square", async () => {
    await setup({ icon: PROBE })

    const slot = tag().children.at(0)
    if (slot === undefined || typeof slot === 'string') {
      throw new TypeError('expected the icon slot')
    }

    expect(styleOf(slot)).toMatchObject({
      height: sizing.kansoIconSm,
      width: sizing.kansoIconSm,
    })
    expect(styleOf(slot).marginLeft).toBeUndefined()
  })

  it.each(TONES)(
    "is handed the words' colour at Kanso's 16dp in %s",
    async (tone, _fill, content) => {
      await setup({ icon: PROBE, tone })

      expect(
        screen.getByTestId('probe', { includeHiddenElements: true }).props,
      ).toMatchObject({ color: content, size: sizing.kansoIconSm })
    },
  )

  it('draws no slot when left out', async () => {
    await setup({ icon: null })

    expect(contents()).toEqual(['Text'])
  })

  it('is drawn as given among the children too', async () => {
    await setup({ children: ['First', PROBE, 'Second'] })

    expect(contents()).toEqual(['Text', 'View', 'Text'])
    expect(labels()).toEqual(['First', 'Second'])
  })
})

describe('the deprecated values', () => {
  it('draws primary as accent-soft, and warns once in development', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    // oxlint-disable-next-line typescript/no-deprecated -- pins what the deprecated value draws
    await setup({ tone: 'primary' })
    await setup({ tone: 'primary' })

    expect(styleOf(tag()).backgroundColor).toBe(colors.accentSoft)
    expect(styleOf(screen.getByText('Label')).color).toBe(colors.onAccentSoft)
    expect(
      warn.mock.calls.filter(([message]) =>
        String(message).includes('tone="primary"'),
      ),
    ).toHaveLength(1)
  })

  it('draws outlined as the filled tag, and warns once in development', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await setup({ variant: 'outlined' })
    await setup({ variant: 'outlined' })

    expect(styleOf(tag()).backgroundColor).toBe(colors.container)
    expect(styleOf(tag()).borderWidth).toBeUndefined()
    expect(
      warn.mock.calls.filter(([message]) =>
        String(message).includes('variant="outlined"'),
      ),
    ).toHaveLength(1)
  })
})

describe('a tag under forced colours on the web', () => {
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

  // The fill is painted over, so the pill keeps its edge as a border, and
  // gives its width back out of the padding, at the sides and the ends.
  it('draws a border where its fill is painted over', async () => {
    await setup({ tone: 'caution' })
    await act(async () => {})

    expect(styleOf(tag())).toMatchObject({
      borderColor: colors.ink,
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 4,
    })
  })

  // The dashed tag's border is already drawn, so the mode keeps it dashed,
  // in `ink`, which the mode recolours, and it stays apart from a filled tag.
  it('keeps a dashed tag dashed, in ink', async () => {
    await setup({ variant: 'dashed' })
    await act(async () => {})

    expect(styleOf(tag())).toMatchObject({
      backgroundColor: 'transparent',
      borderColor: colors.ink,
      borderStyle: 'dashed',
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 4,
    })
  })

  // Yoga counts the border inside the height, so a line of `t-caption`
  // between the border and padding at each end is still Kanso's 26dp.
  it('keeps one line at 26dp with its border', async () => {
    await setup({ tone: 'caution' })
    await act(async () => {})
    const { borderWidth, minHeight, paddingVertical } = styleOf(tag())
    const { lineHeight } = styleOf(screen.getByText('Label'))

    expect(minHeight).toBe(26)
    expect(
      Number(lineHeight) + 2 * (Number(paddingVertical) + Number(borderWidth)),
    ).toBe(26)
  })
})

describe('a tag on iOS and Android', () => {
  it('draws no border, which only the web forces', async () => {
    await setup({ tone: 'caution' })

    expect(styleOf(tag()).borderWidth).toBeUndefined()
  })
})
