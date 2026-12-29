import type { ReactElement } from 'react'
import type { StyleProp, TextStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Highlight } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { ListItem } from '../list-item'
import { Text } from '../text'

// Highlight: the matches it finds, the marks it draws, what it leaves to the
// text around it, and the marked text's contrast in every scheme, read from
// the styles the marks are drawn with.

type Channels = {
  readonly b: number
  readonly g: number
  readonly r: number
}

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

const { theme: light } = scopeFor('light', {})

// A weight of 700 a call site sets over a Text's role.
const BOLD = { fontWeight: '700' } as const

const SENTENCE = 'Open the reading plan before the next session'

// A row's headline and the line under it, marked.
const TITLE = (
  <Highlight query="plan" testID="highlight">
    Reading plan
  </Highlight>
)

const SUPPORTING = (
  <Highlight query="plan" testID="highlight">
    Supporting line of the plan
  </Highlight>
)

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${colour}`)
  }
  const [, r = '0', g = '0', b = '0'] = hex
  return {
    b: Number.parseInt(b, 16),
    g: Number.parseInt(g, 16),
    r: Number.parseInt(r, 16),
  }
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(colour: unknown, ground: unknown) {
  const a = luminanceOf(colour)
  const b = luminanceOf(ground)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

async function drawn(element: ReactElement) {
  await render(element)
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function look(node: { props: { style?: StyleProp<TextStyle> } }): TextStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: unknown) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

function marked(): readonly string[] {
  return marks().map((mark) => String(mark.props.children))
}

// The runs a Highlight draws marked, in order: the host Texts nested in its
// own, each holding one match.
function marks(): readonly TestInstance[] {
  return screen
    .getAllByTestId('highlight')
    .flatMap((root) => root.queryAll((node) => node.type === 'Text'))
    .filter((node) => !node.props.testID)
}

describe('Highlight', () => {
  describe('matching', () => {
    it('marks each place the term occurs, and nothing else', async () => {
      await drawn(
        <Highlight query="plan" testID="highlight">
          Plan the plan, then plant it
        </Highlight>,
      )
      expect(marked()).toEqual(['Plan', 'plan', 'plan'])
    })

    it('ignores case and accents, as the locale compares them', async () => {
      await drawn(
        <Highlight query="cafe plan" testID="highlight">
          Café session, then the CAFE plan
        </Highlight>,
      )
      expect(marked()).toEqual(['Café', 'CAFE', 'plan'])
    })

    it('finds an accented term in plain text', async () => {
      await drawn(
        <Highlight query="CAFÉ" testID="highlight">
          A cafe nearby
        </Highlight>,
      )
      expect(marked()).toEqual(['cafe'])
    })

    it('counts a letter and its combining mark as one, so a decomposed accent is matched whole', async () => {
      await drawn(
        <Highlight query="cafe" testID="highlight">
          {'A café nearby'}
        </Highlight>,
      )
      expect(marked()).toEqual(['café'])
    })

    it('takes in a soft hyphen inside the word, and ß against ss', async () => {
      await drawn(
        <I18nProvider locale="de-DE">
          <Highlight query="planning strasse" testID="highlight">
            {'Die plan­ning an der Straße'}
          </Highlight>
        </I18nProvider>,
      )
      expect(marked()).toEqual(['plan­ning', 'Straße'])
    })

    it.each<readonly [string, string, string, string, readonly string[]]>([
      ['ss against ß', 'de-DE', 'An der Straße', 'strasse', ['Straße']],
      ['ß against ss', 'de-DE', 'An der Strasse', 'straße', ['Strasse']],
      ['ae against æ in English', 'en-US', 'An æsthetic', 'ae', ['æ']],
      ['ae kept apart from æ in Danish', 'da-DK', 'En æble', 'ae', []],
      [
        'two ß, more than one character off',
        'de-DE',
        'Großstraße',
        'grossstrasse',
        [],
      ],
      ['a three-letter ligature', 'en-US', 'The \uFB03ce', 'office', []],
    ])(
      'matches %s as the locale does',
      async (_name, locale, text, query, expected) => {
        await drawn(
          <I18nProvider locale={locale}>
            <Highlight query={query} testID="highlight">
              {text}
            </Highlight>
          </I18nProvider>,
        )
        expect(marked()).toEqual(expected)
      },
    )

    it('keeps apart two letters the locale keeps apart', async () => {
      await drawn(
        <>
          <I18nProvider locale="sv-SE">
            <Highlight query="a" testID="highlight">
              Å
            </Highlight>
          </I18nProvider>
          <I18nProvider locale="en-US">
            <Highlight query="a" testID="highlight">
              Å
            </Highlight>
          </I18nProvider>
        </>,
      )
      expect(marked()).toEqual(['Å'])
      expect(screen.getAllByTestId('highlight').at(0)?.props.children).toBe('Å')
    })

    it('marks a term’s own overlapping repeats at the first', async () => {
      await drawn(
        <Highlight query="ana" testID="highlight">
          banana
        </Highlight>,
      )
      expect(marked()).toEqual(['ana'])
      expect(screen.getByTestId('highlight').props.children).toEqual([
        'b',
        expect.anything(),
        'na',
      ])
    })

    // Each text holds the term inside a longer character and on its own: a
    // mark inside the longer one would split it, and a term the collator
    // equates with the whole character marks all of it.
    it.each<readonly [string, string, string, readonly string[]]>([
      ['a skin tone', 'Wave 👋🏽 and 👋', '👋', ['👋']],
      ['a joined family', 'The 👨‍👩‍👧 and 👨', '👨', ['👨']],
      ['a flag', 'Flags 🇧🇷🇵🇹', '🇷🇵 🇵🇹', ['🇵🇹']],
      ['a keycap', 'Press 1️⃣ now', '1', ['1️⃣']],
      ['a variation selector', 'Smile ☺️ there', '☺', ['☺️']],
      ['a subdivision flag', 'See 🏴󠁧󠁢󠁳󠁣󠁴󠁿 flag', '🏴', ['🏴󠁧󠁢󠁳󠁣󠁴󠁿']],
      ['a thumb with a skin tone', 'Up 👍🏽 here', '👍', []],
      ['two flags side by side', 'Flags 🇧🇷🇨🇦', '🇷🇨', []],
      [
        'decomposed Hangul against composed',
        '\u1112\u1161\u11AB 글',
        '한',
        ['\u1112\u1161\u11AB'],
      ],
      [
        'composed Hangul against decomposed',
        '한 글',
        '\u1112\u1161\u11AB',
        ['한'],
      ],
    ])('keeps %s whole', async (_name, text, query, expected) => {
      await drawn(
        <Highlight query={query} testID="highlight">
          {text}
        </Highlight>,
      )
      expect(marked()).toEqual(expected)
    })

    it('draws terms that meet or overlap as one mark', async () => {
      await drawn(
        <Highlight query="read ading plan" testID="highlight">
          {SENTENCE}
        </Highlight>,
      )
      expect(marked()).toEqual(['reading', 'plan'])
    })

    it('draws the text alone for an empty or white-space query', async () => {
      await drawn(
        <>
          <Highlight query="" testID="highlight">
            {SENTENCE}
          </Highlight>
          <Highlight query={'  \t'} testID="highlight">
            {SENTENCE}
          </Highlight>
          <Highlight query="absent" testID="highlight">
            {SENTENCE}
          </Highlight>
        </>,
      )
      expect(marks()).toHaveLength(0)
      for (const root of screen.getAllByTestId('highlight')) {
        expect(root.props.children).toBe(SENTENCE)
      }
    })

    it('marks Arabic, right to left, with its vowel marks ignored', async () => {
      await drawn(
        <I18nProvider locale="ar-EG">
          <Highlight query="القراءة" testID="highlight">
            افتح خطة القِراءة قبل الجلسة
          </Highlight>
        </I18nProvider>,
      )
      expect(marked()).toEqual(['القِراءة'])
    })
  })

  describe('reading', () => {
    it('reads as one string, with no role or name on the root or a mark', async () => {
      await drawn(
        <Text>
          <Highlight query="plan" testID="highlight">
            {SENTENCE}
          </Highlight>
        </Text>,
      )
      expect(screen.getByText(SENTENCE)).toBeOnTheScreen()
      const root = screen.getByTestId('highlight')
      for (const node of [root, ...marks()]) {
        expect(node.props.accessibilityRole).toBeUndefined()
        expect(node.props.role).toBeUndefined()
        expect(node.props.accessibilityLabel).toBeUndefined()
        expect(node.props['aria-label']).toBeUndefined()
        expect(node.props.accessible).toBeUndefined()
      }
    })

    it('keeps the call site’s props on the root', async () => {
      await drawn(
        <Highlight numberOfLines={2} query="plan" testID="highlight">
          {SENTENCE}
        </Highlight>,
      )
      expect(screen.getByTestId('highlight').props.numberOfLines).toBe(2)
    })
  })

  describe('drawing', () => {
    it('fills each mark with the soft accent, its text on it, underlined, at kanso-xs corners', async () => {
      await drawn(
        <Highlight query="plan" testID="highlight">
          {SENTENCE}
        </Highlight>,
      )
      const style = look(marks().at(0) ?? { props: {} })
      expect(style.backgroundColor).toBe(light.colors.accentSoft)
      expect(style.color).toBe(light.colors.onAccentSoft)
      expect(style.borderRadius).toBe(light.radii.kansoXs)
      expect(style.paddingHorizontal).toBe(1)
      expect(style.textDecorationLine).toBe('underline')
    })

    it('sets no type of its own, so the text around it gives its size and line', async () => {
      await drawn(
        <ThemeScope theme={LARGE_TEXT}>
          <Text testID="outer" variant="titleLarge">
            <Highlight query="plan" testID="highlight">
              {SENTENCE}
            </Highlight>
          </Text>
        </ThemeScope>,
      )
      const { theme } = scopeFor('light', LARGE_TEXT)
      const root = screen.getByTestId('highlight')
      expect(look(root)).toEqual({})
      const mark = look(marks().at(0) ?? { props: {} })
      expect(mark.fontSize).toBeUndefined()
      expect(mark.lineHeight).toBeUndefined()
      expect(mark.letterSpacing).toBeUndefined()
      const outer = screen.getByTestId('outer')
      expect(look(outer).fontSize).toBe(theme.typography.titleLargeSize)
      expect(theme.typography.titleLargeSize).toBeGreaterThan(
        light.typography.titleLargeSize,
      )
    })

    it.each<readonly [string, 'bodyLarge' | 'titleSmall']>([
      ['regular', 'bodyLarge'],
      ['bold', 'titleSmall'],
    ])('underlines a mark in %s text', async (_name, variant) => {
      await drawn(
        <Text
          style={variant === 'titleSmall' ? BOLD : undefined}
          variant={variant}
        >
          <Highlight query="plan" testID="highlight">
            {SENTENCE}
          </Highlight>
        </Text>,
      )
      expect(look(marks().at(0) ?? { props: {} }).textDecorationLine).toBe(
        'underline',
      )
    })

    it('keeps the face and weight of the text around it', async () => {
      await drawn(
        <Text testID="outer" variant="titleSmall">
          <Highlight query="plan" testID="highlight">
            {SENTENCE}
          </Highlight>
        </Text>,
      )
      const mark = look(marks().at(0) ?? { props: {} })
      expect(mark.fontWeight).toBeUndefined()
      expect(mark.fontFamily).toBeUndefined()
      expect(mark.fontStyle).toBeUndefined()
    })

    it('marks a row’s headline and the line under it', async () => {
      await drawn(<ListItem supporting={SUPPORTING}>{TITLE}</ListItem>)
      expect(marked()).toEqual(['plan', 'plan'])
    })
  })

  describe.each(SCHEMES)('in %s', (_name, scheme, product, theme) => {
    it('holds the marked text to 4.5:1 on its fill, on the paper, on the surface and on the sunken surface', async () => {
      await drawn(
        <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
          <Text>
            <Highlight query="plan" testID="highlight">
              {SENTENCE}
            </Highlight>
          </Text>
        </ThemeScope>,
      )
      const { theme: resolved } = scopeFor(scheme, theme, product)
      const style = look(marks().at(0) ?? { props: {} })
      expect(
        contrastOf(style.color, style.backgroundColor),
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(style.color, resolved.colors.paper),
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(style.color, resolved.colors.kansoSurface),
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(style.color, resolved.colors.surfaceSunken),
      ).toBeGreaterThanOrEqual(4.5)
    })
  })
})
