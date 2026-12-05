import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  I18nManager,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import type { AppBarProps } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { AppBar } from '.'
import { warnDeprecated, warnIgnored } from '../../deprecation'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { IconButton } from '../icon-button'
import { Link } from '../link'

// The warnings, which say what they say once per process, so a suite that
// draws a deprecated prop twice reads the calls rather than the console.
jest.mock('../../deprecation', () => ({
  warnDeprecated: jest.fn(),
  warnIgnored: jest.fn(),
}))

const { theme } = scopeFor('light', {})
const { colors, spacing, typography } = theme

// Kanso's top bar, which a page head collapses to.
const TOP_BAR = 56

// Each size, its minimum height without a subtitle and with one, and the
// Kanso type role its headline is set in, as kanso-ui's.
const SIZES: [
  NonNullable<AppBarProps['size']>,
  number,
  number,
  'tDisplay' | 'tHeadline' | 'tSection',
][] = [
  ['sm', TOP_BAR, TOP_BAR, 'tSection'],
  ['md', 128, 150, 'tHeadline'],
  ['lg', 140, 162, 'tDisplay'],
]

// What a kicker adds: its `t-label` line and the 2dp between it and the
// headline.
const KICKER_LINE = typography.tLabelLineHeight + spacing.kanso2xs

// A theme of its own, which nothing else renders under.
const OWN_THEME: KuiTheme = {}

// The slots most cases fill.
const BACK = (
  <IconButton aria-label="Back">
    <NativeText>B</NativeText>
  </IconButton>
)
const SEARCH = (
  <IconButton aria-label="Search">
    <NativeText>S</NativeText>
  </IconButton>
)

// The bar's surface, its outermost view.
function bar() {
  return screen.getByTestId('bar')
}

// The button inside a slot, which is the slot's first child.
function buttonIn(slot: TestInstance) {
  return child(slot.children[0])
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// Whether a ref holds a component instance, which carries its props.
function hasProps(value: unknown): value is { props: object } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'props' in value &&
    typeof value.props === 'object'
  )
}

function headline() {
  return screen.getByRole('heading')
}

// What an icon in a slot is handed, written out where a test can read it.
function Probe({ testID }: { readonly testID: string }) {
  const { color, size } = useIconStyle()

  return <View style={probeStyle(color, size)} testID={testID} />
}

function probeStyle(color: unknown, size: number): ViewStyle {
  return { borderColor: String(color), height: size }
}

async function renderBar(props: Partial<AppBarProps> = {}) {
  return render(<AppBar headline="Headline" testID="bar" {...props} />)
}

// The row inside the safe area, which the bar's contents are laid out in.
function row() {
  return child(safeArea().children[0])
}

// The safe area, inside the provider of its own it reads its insets from.
function safeArea() {
  return child(child(bar().children[0]).children[0])
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

afterEach(() => {
  jest.mocked(warnDeprecated).mockClear()
  jest.mocked(warnIgnored).mockClear()
  Reflect.deleteProperty(globalThis, 'matchMedia')
})

describe('AppBar', () => {
  describe('semantics', () => {
    it('is a heading for a screen reader', async () => {
      await renderBar()

      expect(headline()).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
    })

    it('finds its actions by role and name', async () => {
      await renderBar({ leading: BACK, trailing: SEARCH })

      expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
    })

    it.each(['sm', 'md', 'lg'] as const)(
      'draws a subtitle under the headline at %s, in t-body-small and ink-muted',
      async (size) => {
        await renderBar({ size, subtitle: 'Supporting line' })

        expect(textStyleOf(screen.getByText('Supporting line'))).toMatchObject({
          color: colors.inkMuted,
          fontSize: typography.tBodySmallSize,
          lineHeight: typography.tBodySmallLineHeight,
        })
      },
    )

    // Kanso's page head: the top bar holding the slots, and the text under
    // it, 8dp below the top bar and 24dp above the bar's foot.
    it.each(['md', 'lg'] as const)(
      'keeps the slots in the 56dp top bar above the page head at %s',
      async (size) => {
        await renderBar({ leading: BACK, size, trailing: SEARCH })

        // The nearest view around the back button 56dp tall.
        let strip: null | TestInstance = screen.getByRole('button', {
          name: 'Back',
        })
        while (strip !== null && styleOf(strip).height !== TOP_BAR) {
          strip = strip.parent
        }
        const below = headline().parent

        expect(styleOf(strip ?? { props: {} })).toMatchObject({
          height: TOP_BAR,
        })
        expect(strip?.parent).toBe(below?.parent)
        expect(strip?.parent?.children.indexOf(strip)).toBe(0)
        expect(styleOf(below ?? { props: {} })).toMatchObject({
          gap: spacing.kanso2xs,
          justifyContent: 'flex-end',
          paddingBottom: spacing.kanso2xl,
          paddingTop: spacing.kansoSm,
        })
      },
    )

    // Kanso's rule: the page's title is the heading, and the product's name,
    // which a slot may hold, is not.
    it('makes the headline the one heading, whatever the slots hold', async () => {
      await renderBar({
        leading: <NativeText>Product</NativeText>,
        size: 'md',
        subtitle: 'Supporting line',
        trailing: SEARCH,
      })

      expect(screen.getAllByRole('heading')).toHaveLength(1)
      expect(headline()).toHaveTextContent('Headline')
    })

    it('wraps a long headline rather than truncating it', async () => {
      await renderBar()

      expect(headline().props.numberOfLines).toBeUndefined()
    })

    it('draws neither slot nor headline it was not given', async () => {
      await render(<AppBar testID="bar" />)

      expect(screen.queryByRole('heading')).toBeNull()
      expect(row().children).toHaveLength(1)
    })
  })

  describe.each(SIZES)('at %s', (size, plain, withSubtitle, role) => {
    it(`is at least ${String(plain)}dp tall`, async () => {
      await renderBar({ size })

      expect(styleOf(row()).minHeight).toBe(plain)
      expect(styleOf(row()).height).toBeUndefined()
    })

    it(`is at least ${String(withSubtitle)}dp tall with a subtitle`, async () => {
      await renderBar({ size, subtitle: 'Supporting line' })

      expect(styleOf(row()).minHeight).toBe(withSubtitle)
    })

    it(`sets the headline in ${role} and ink`, async () => {
      await renderBar({ size })

      expect(textStyleOf(headline())).toMatchObject({
        color: colors.ink,
        fontSize: typography[`${role}Size`],
        letterSpacing: typography[`${role}Tracking`],
        lineHeight: typography[`${role}LineHeight`],
      })
    })
  })

  describe('collapsed', () => {
    it.each(['md', 'lg'] as const)(
      'moves the page head of %s up into the top bar',
      async (size) => {
        await renderBar({ collapsed: true, size, subtitle: 'Supporting line' })

        expect(styleOf(row()).minHeight).toBe(TOP_BAR)
        expect(textStyleOf(headline()).fontSize).toBe(typography.tSectionSize)
        expect(screen.getByText('Supporting line')).toBeTruthy()
      },
    )

    it('leaves the small bar as it is', async () => {
      await renderBar({ collapsed: true, subtitle: 'Supporting line' })

      expect(styleOf(row()).minHeight).toBe(TOP_BAR)
      expect(screen.getByText('Supporting line')).toBeTruthy()
    })
  })

  describe('the kicker', () => {
    it.each(['md', 'lg'] as const)(
      'draws a kicker over the headline at %s, in t-label and ink-muted, tracked 0.2dp',
      async (size) => {
        await renderBar({ kicker: 'Kicker', size })

        const kicker = screen.getByText('Kicker')
        const words = headline().parent

        expect(textStyleOf(kicker)).toMatchObject({
          color: colors.inkMuted,
          fontSize: typography.tLabelSize,
          fontWeight: 500,
          letterSpacing: 0.2,
          lineHeight: typography.tLabelLineHeight,
        })
        expect(kicker.parent?.parent).toBe(words)
        expect(words?.children.indexOf(kicker.parent ?? kicker)).toBe(0)
        expect(words?.children.indexOf(headline())).toBe(1)
      },
    )

    it.each<[NonNullable<AppBarProps['size']>, number, number]>([
      ['md', 128, 150],
      ['lg', 140, 162],
    ])('makes %s taller by its line', async (size, plain, withSubtitle) => {
      const { rerender } = await renderBar({ kicker: 'Kicker', size })

      expect(styleOf(row()).minHeight).toBe(plain + KICKER_LINE)

      await rerender(
        <AppBar
          headline="Headline"
          kicker="Kicker"
          size={size}
          subtitle="Supporting line"
          testID="bar"
        />,
      )

      expect(styleOf(row()).minHeight).toBe(withSubtitle + KICKER_LINE)
    })

    it('stays out of the heading, which keeps the headline as its name', async () => {
      await renderBar({ kicker: 'Kicker', size: 'md' })

      expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
      expect(screen.queryByRole('heading', { name: /Kicker/u })).toBeNull()
    })

    it.each(['md', 'lg'] as const)(
      'goes as %s collapses, leaving the headline as the name',
      async (size) => {
        await renderBar({ collapsed: true, kicker: 'Kicker', size })

        expect(screen.queryByText('Kicker')).toBeNull()
        expect(styleOf(row()).minHeight).toBe(TOP_BAR)
        expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
      },
    )

    it('is not drawn by the small bar', async () => {
      await renderBar({ kicker: 'Kicker' })

      expect(screen.queryByText('Kicker')).toBeNull()
      expect(styleOf(row()).minHeight).toBe(TOP_BAR)
    })

    // A lone link is drawn as a press area around its Text, which a column
    // stretches: across the bar, it took a press anywhere on the line.
    it.each<[NonNullable<AppBarProps['align']>, string]>([
      ['start', 'flex-start'],
      ['center', 'center'],
    ])(
      'keeps a link to its words, aligned at %s',
      async (align, alignItems) => {
        await renderBar({
          // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
          align,
          kicker: <Link href="/parent">Parent</Link>,
          size: 'md',
        })

        let line: null | TestInstance = screen.getByRole('link', {
          name: 'Parent',
        })
        while (line !== null && line.parent !== headline().parent) {
          line = line.parent
        }

        expect(styleOf(line ?? { props: {} }).alignItems).toBe(alignItems)
      },
    )

    // A link's press reaches 16dp above its line, into the strip the icon
    // buttons sit in, and the later sibling takes a press where two meet.
    it('draws only the icon buttons over the text, so each keeps its target', async () => {
      await renderBar({ kicker: 'Kicker', leading: BACK, size: 'md' })

      let strip: null | TestInstance = screen.getByRole('button', {
        name: 'Back',
      })
      while (strip !== null && styleOf(strip).height !== TOP_BAR) {
        strip = strip.parent
      }

      expect(styleOf(strip ?? { props: {} })).toMatchObject({
        pointerEvents: 'box-none',
        zIndex: 1,
      })
      // The slot and the gap beside it leave the press to the link, so only
      // the button itself stands over the link's reach.
      const [slot, gap] = (strip?.children ?? []).map(child)
      expect(styleOf(slot).pointerEvents).toBe('box-none')
      expect(styleOf(gap).pointerEvents).toBe('none')
    })

    describe('laid out as a row', () => {
      it('lays the controls it holds out as views beside one another, not inside a text', async () => {
        await renderBar({
          kicker: (
            <>
              <IconButton aria-label="Day before">
                <NativeText>‹</NativeText>
              </IconButton>
              <NativeText>Thu, Nov 19</NativeText>
              <IconButton aria-label="Day after">
                <NativeText>›</NativeText>
              </IconButton>
            </>
          ),
          kickerLayout: 'row',
          size: 'md',
        })

        const before = screen.getByRole('button', { name: 'Day before' })
        let line: null | TestInstance = before
        while (line !== null && line.parent !== headline().parent) {
          line = line.parent
        }

        expect(line?.type).toBe('View')
        expect(styleOf(line ?? { props: {} })).toMatchObject({
          alignItems: 'center',
          flexDirection: 'row',
          flexWrap: 'wrap',
        })
        expect(screen.getByRole('button', { name: 'Day after' })).toBeTruthy()
        expect(screen.getByText('Thu, Nov 19')).toBeTruthy()
        expect(headline().parent?.children.indexOf(line ?? before)).toBe(0)
      })

      it('centres the row in a centred bar', async () => {
        await renderBar({
          // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
          align: 'center',
          kicker: <NativeText>Thu, Nov 19</NativeText>,
          kickerLayout: 'row',
          size: 'md',
        })

        const line = screen.getByText('Thu, Nov 19').parent
        expect(styleOf(line ?? { props: {} }).justifyContent).toBe('center')
      })

      it('is not drawn by the small bar', async () => {
        await renderBar({
          kicker: <NativeText>Thu, Nov 19</NativeText>,
          kickerLayout: 'row',
        })

        expect(screen.queryByText('Thu, Nov 19')).toBeNull()
      })

      it('goes as the bar collapses', async () => {
        await renderBar({
          collapsed: true,
          kicker: <NativeText>Thu, Nov 19</NativeText>,
          kickerLayout: 'row',
          size: 'md',
        })

        expect(screen.queryByText('Thu, Nov 19')).toBeNull()
      })
    })

    it('holds a link, which a screen reader finds by its name', async () => {
      await renderBar({
        kicker: <Link href="/parent">Parent</Link>,
        size: 'md',
      })

      expect(screen.getByRole('link', { name: 'Parent' })).toBeTruthy()
    })
  })

  describe('the safe area', () => {
    it('keeps the contents clear of the top and the sides', async () => {
      await renderBar()

      expect(child(bar().children[0]).type).toBe('RNCSafeAreaProvider')
      expect(safeArea().type).toBe('RNCSafeAreaView')
      expect(safeArea().props.edges).toEqual({
        bottom: 'off',
        left: 'additive',
        right: 'additive',
        top: 'additive',
      })
    })

    it('paints its paper around the inset', async () => {
      await renderBar()

      expect(styleOf(bar()).backgroundColor).toBe(colors.paper)
      expect(styleOf(safeArea()).backgroundColor).toBeUndefined()
    })
  })

  describe('the content inset', () => {
    it("starts the headline at Kanso's 16dp page margin", async () => {
      await renderBar()

      expect(styleOf(row())).toMatchObject({
        paddingEnd: spacing.kansoLg,
        paddingStart: spacing.kansoLg,
      })
    })

    it('puts a slot glyph rather than its target at the inset', async () => {
      await renderBar({ leading: BACK, trailing: SEARCH })

      // The target's 12dp around a 24dp glyph, and the slot's 4dp.
      expect(styleOf(row())).toMatchObject({
        paddingEnd: spacing.kansoLg - 12,
        paddingStart: spacing.kansoLg - 12,
      })
    })

    it('takes an inset of the call site', async () => {
      await renderBar({ contentInset: 24, trailing: SEARCH })

      expect(styleOf(row())).toMatchObject({ paddingEnd: 12, paddingStart: 24 })
    })

    it('stops at zero for an inset smaller than a glyph', async () => {
      await renderBar({ contentInset: 4, leading: BACK })

      expect(styleOf(row()).paddingStart).toBe(0)
    })

    it('stops growing at the measure it is given', async () => {
      await renderBar({ contentMaxInlineSize: 600 })

      expect(styleOf(row())).toMatchObject({ maxWidth: 600, width: '100%' })
      expect(styleOf(safeArea()).alignItems).toBe('center')
    })

    it('spaces two buttons by their targets', async () => {
      await renderBar({ trailing: [BACK, SEARCH] })

      expect(styleOf(child(row().children[1]))).toMatchObject({
        flexShrink: 0,
        gap: 8,
        paddingHorizontal: 4,
      })
    })
  })

  describe('the slots', () => {
    it.each(['leading', 'trailing'] as const)(
      'hand an icon in the %s slot ink at 24dp',
      async (slot) => {
        await renderBar({ [slot]: <Probe testID="icon" /> })

        expect(styleOf(screen.getByTestId('icon'))).toMatchObject({
          borderColor: colors.ink,
          height: 24,
        })
      },
    )
  })

  describe('align', () => {
    it('centres the text', async () => {
      await renderBar({
        // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
        align: 'center',
        size: 'md',
        subtitle: 'Supporting line',
      })

      expect(textStyleOf(headline()).textAlign).toBe('center')
      expect(textStyleOf(screen.getByText('Supporting line')).textAlign).toBe(
        'center',
      )
    })

    it('starts the text by default', async () => {
      await renderBar()

      expect(textStyleOf(headline()).textAlign).toBeUndefined()
      expect(warnDeprecated).not.toHaveBeenCalled()
    })

    it('says in development that centre is deprecated', async () => {
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      await renderBar({ align: 'center' })

      expect(warnDeprecated).toHaveBeenCalledWith(
        'AppBar',
        'align="center"',
        expect.any(String),
      )
    })
  })

  describe("kanso-ui's web bar", () => {
    it('draws the phone bar for variant web, and says so once', async () => {
      await renderBar({ size: 'md', variant: 'web' })

      expect(styleOf(row()).minHeight).toBe(128)
      expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
      expect(warnIgnored).toHaveBeenCalledWith(
        'AppBar',
        'variant="web"',
        expect.any(String),
      )
    })

    it('draws no search, and says so once', async () => {
      await renderBar({ search: <NativeText>Search field</NativeText> })

      expect(screen.queryByText('Search field')).toBeNull()
      expect(screen.queryByRole('search')).toBeNull()
      expect(warnIgnored).toHaveBeenCalledWith(
        'AppBar',
        'search',
        expect.any(String),
      )
      expect(warnIgnored).toHaveBeenCalledTimes(1)
    })
  })

  describe('scrolled', () => {
    it("draws Kanso's divider hairline along the foot, in place of a fill", async () => {
      await renderBar({ scrolled: true })

      expect(styleOf(bar()).backgroundColor).toBe(colors.paper)
      expect(styleOf(screen.getByTestId('app-bar-rule'))).toMatchObject({
        backgroundColor: colors.divider,
        bottom: 0,
        height: 1,
        position: 'absolute',
      })
    })

    // The hairline's fill is painted over under forced colours, so it is
    // drawn as an edge the mode recolours.
    it('draws the hairline as an edge under forced colours on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      Object.defineProperty(globalThis, 'matchMedia', {
        configurable: true,
        value: () => ({
          addEventListener() {},
          matches: true,
          removeEventListener() {},
        }),
      })
      await renderBar({ scrolled: true })

      expect(styleOf(screen.getByTestId('app-bar-rule'))).toMatchObject({
        borderTopColor: colors.ink,
        borderTopWidth: 1,
      })
    })

    it('draws no hairline over content that has not scrolled', async () => {
      await renderBar()

      expect(screen.queryByTestId('app-bar-rule')).toBeNull()
    })
  })

  describe('pinned', () => {
    it('is drawn over what follows it', async () => {
      await renderBar({ pinned: true })

      expect(styleOf(bar()).zIndex).toBe(1)
    })

    it('takes no stacking of its own otherwise', async () => {
      await renderBar()

      expect(styleOf(bar()).zIndex).toBeUndefined()
    })
  })

  describe('in a right-to-left layout', () => {
    it('leaves the row to put the leading slot at the start, on the right', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <ThemeScope theme={OWN_THEME}>
          <AppBar
            headline="Headline"
            leading={BACK}
            testID="bar"
            trailing={SEARCH}
          />
        </ThemeScope>,
      )

      expect(styleOf(row()).flexDirection).toBe('row')
      expect(styleOf(row()).direction).toBeUndefined()
      expect(screen.getByRole('button', { name: 'Back' })).toBe(
        buttonIn(child(row().children[0])),
      )
      expect(styleOf(row()).paddingStart).toBe(spacing.kansoLg - 12)
    })
  })

  describe('the headline', () => {
    it('hands its text to a ref of the call site, the heading a screen reader focuses', async () => {
      const ref = createRef<ComponentRef<typeof NativeText>>()
      await renderBar({ headlineRef: ref, kicker: 'Kicker', size: 'md' })

      // Under Jest the ref is React Native's mock Text, whose props are the
      // ones the bar drew the heading with.
      const drawn: unknown = ref.current
      expect(hasProps(drawn) ? drawn.props : null).toMatchObject({
        children: 'Headline',
        role: 'heading',
      })
    })

    it('leaves the ref empty while the bar draws no headline', async () => {
      const ref = createRef<ComponentRef<typeof NativeText>>()
      await renderBar({ headline: undefined, headlineRef: ref })

      expect(ref.current).toBeNull()
    })
  })

  describe('the root', () => {
    it('takes a ref and a style of the call site', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await renderBar({ ref, style: { marginTop: 8 } })

      expect(ref.current).not.toBeNull()
      expect(styleOf(bar()).marginTop).toBe(8)
    })

    it('hands a layout event to the call site', async () => {
      const onLayout = jest.fn()
      await renderBar({ onLayout })

      expect(bar().props.onLayout).toBe(onLayout)
    })
  })
})
