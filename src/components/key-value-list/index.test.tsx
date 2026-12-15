import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import {
  AccessibilityInfo,
  Dimensions,
  Platform,
  StyleSheet,
} from 'react-native'

import type { KeyValueListItem, KeyValueListProps } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { KeyValueList } from '.'
import { TARGET_SIZE } from '../../press'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { Tag } from '../tag'

// KeyValueList: what a screen reader hears, each pair as one element and its
// Copy button beside it; the label column and the turn from beside to
// stacked that its measure makes, at the default text and at twice it; the
// Copy button's target, words and announcement; a layout with no side of
// its own; nothing that moves, so nothing for reduced motion to turn off;
// and the contrast of every word in every scheme, read from what is drawn.
// Its layout in a real browser is in layout.browser.test.tsx.

const mockSetStringAsync = jest.fn<(text: string) => Promise<boolean>>()

// The app has expo-clipboard installed in this file, as CopyField's own
// index.test.tsx does; the import is settled once per file.
jest.mock(
  'expo-clipboard',
  () => ({
    setStringAsync: async (text: string) => mockSetStringAsync(text),
  }),
  { virtual: true },
)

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

const ITEMS: readonly KeyValueListItem[] = [
  { label: 'Access', value: 'Read and change' },
  {
    isFigure: true,
    label: 'Expires',
    tag: <Tag tone="caution">Expires in 9 days</Tag>,
    value: '2026-12-14',
  },
  { isFigure: true, label: 'Version', value: '2.8.1' },
  {
    copyValue: 'b7e1c04f9a2d',
    isFigure: true,
    label: 'Commit',
    value: 'b7e1c04f9a2d',
  },
]

// A pair in each role with a Copy button, and a theme whose figures are set
// on a taller line than its labels.
const COPIES: readonly KeyValueListItem[] = [
  { copyValue: 'Read and change', label: 'Access', value: 'Read and change' },
  { copyValue: '2.8.1', isFigure: true, label: 'Version', value: '2.8.1' },
]

const TALLER_FIGURES: KuiTheme = {
  '--kui-typography-t-figure-small-line-height': '28px',
}

const HIDDEN = { includeHiddenElements: true } as const

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// How long the button says Copied, as on web.
const DWELL = 2000

const { theme: LIGHT } = scopeFor('light', {})

// The label role at twice its size, as a theme sets it.
const LARGER_LABEL: KuiTheme = {
  '--kui-typography-t-label-line-height': '36px',
  '--kui-typography-t-label-size': '26px',
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setImmediate'] })
  mockSetStringAsync.mockResolvedValue(true)
  // Jest's own window reports twice the default text size; the list reads
  // it, so every case starts at the default and the ones about larger text
  // set it themselves.
  atFontScale(1)
})

afterEach(() => {
  Dimensions.set(INITIAL)
  jest.useRealTimers()
  jest.restoreAllMocks()
})

// The device's text size, as the platform reports it.
function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale },
    window: { ...INITIAL.window, fontScale },
  })
}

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

function items() {
  return screen.getAllByTestId('key-value-list-item')
}

function labels() {
  return screen.getAllByTestId('key-value-list-label')
}

// Lays the list out `width` wide with every label `word` wide on one line,
// as a device does once the list is drawn.
async function layOut(width: number, word: number, count = ITEMS.length) {
  await fireEvent(screen.getByTestId('list'), 'layout', {
    nativeEvent: { layout: { height: 200, width, x: 0, y: 0 } },
  })
  for (let index = 0; index < count; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one layout after another
    await fireEvent(
      screen.getByTestId(`key-value-list-ruler-${String(index)}`, HIDDEN),
      'layout',
      { nativeEvent: { layout: { height: 18, width: word, x: 0, y: 0 } } },
    )
  }
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function look(node: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: unknown) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

function nth(list: readonly TestInstance[], index: number): TestInstance {
  const found = list.at(index)
  if (found === undefined) {
    throw new TypeError(`expected an element at ${String(index)}`)
  }
  return found
}

function pairs() {
  return screen.getAllByTestId('key-value-list-pair')
}

async function renderList(props: Partial<KeyValueListProps> = {}) {
  await render(<KeyValueList items={ITEMS} testID="list" {...props} />)
  await settle()
}

// Lets the clipboard's import and a write settle, and React render what
// they set, without moving the clock.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => {
      setImmediate(resolve)
    })
  })
}

// The strings an element draws, in order, as VoiceOver and TalkBack join
// them for an `accessible` view.
function spokenOf(element: TestInstance) {
  return element
    .queryAll((node) => node.type === 'Text')
    .flatMap((node) => {
      const { children } = node.props as { children?: unknown }
      return typeof children === 'string' ? [children] : []
    })
}

function values() {
  return screen.getAllByTestId('key-value-list-value')
}

describe('KeyValueList', () => {
  describe('what a screen reader hears', () => {
    it('reads each pair as one element: its label, its value and its tag', async () => {
      await renderList()

      expect(items()).toHaveLength(ITEMS.length)
      for (const item of items()) {
        expect(item.props.accessible).toBe(true)
      }
      expect(items().map((item) => spokenOf(item))).toEqual([
        ['Access', 'Read and change'],
        ['Expires', '2026-12-14', 'Expires in 9 days'],
        ['Version', '2.8.1'],
        ['Commit', 'b7e1c04f9a2d'],
      ])
    })

    // VoiceOver and TalkBack join the drawn text of an `accessible` view, so
    // a name of its own would be a copy that could drift from what is shown.
    it('names no pair itself, so iOS reads its name through its Text', async () => {
      await renderList()

      for (const item of items()) {
        expect(item.props['aria-label']).toBeUndefined()
        expect(item.props.accessibilityLabel).toBeUndefined()
      }
    })

    it('puts the Copy button beside the pair, outside the element that hides what it holds', async () => {
      await renderList()

      const button = screen.getByRole('button', { name: 'Copy Commit' })
      for (const item of items()) {
        expect(item.queryAll((node) => node === button)).toHaveLength(0)
      }
      const last = nth(pairs(), -1)
      expect(last.queryAll((node) => node === button).length).toBeGreaterThan(0)
    })

    it('draws a Copy button only where a pair has a value to copy', async () => {
      await renderList()

      expect(screen.getAllByRole('button')).toHaveLength(1)
      expect(screen.getAllByTestId('key-value-list-copy')).toHaveLength(1)
    })

    it('keeps the value out of the Copy button’s name', async () => {
      await renderList()

      const button = screen.getByRole('button', { name: 'Copy Commit' })
      expect(String(button.props['aria-label'])).not.toContain('b7e1c04f9a2d')
    })

    it('is a named group with a name, and none without', async () => {
      await renderList({ 'aria-label': 'Build details' })
      expect(screen.getByTestId('list').props.role).toBe('group')
      expect(screen.getByTestId('list').props['aria-label']).toBe(
        'Build details',
      )
      expect(screen.getByTestId('list').props.collapsable).toBe(false)

      await renderList()
      expect(screen.getByTestId('list').props.role).toBeUndefined()
    })

    it('is named by aria-labelledby as by aria-label', async () => {
      await renderList({ 'aria-labelledby': 'heading' })

      expect(screen.getByTestId('list').props.role).toBe('group')
      expect(screen.getByTestId('list').props['aria-labelledby']).toBe(
        'heading',
      )
    })

    // An empty name names nothing, so it is no group either, rather than a
    // group a screen reader announces with no name.
    it('is no group with an empty name', async () => {
      await renderList({ 'aria-label': '', 'aria-labelledby': '' })

      const root = screen.getByTestId('list')
      expect(root.props.role).toBeUndefined()
      expect(root.props['aria-label']).toBeUndefined()
      expect(root.props['aria-labelledby']).toBeUndefined()
    })

    it('hides the copies the measure reads', async () => {
      await renderList()

      const ruler = screen.getByTestId('key-value-list-ruler', HIDDEN)
      expect(ruler.props['aria-hidden']).toBe(true)
      expect(ruler.props.importantForAccessibility).toBe('no-hide-descendants')
      expect(screen.getAllByText('Access')).toHaveLength(1)
    })
  })

  describe('copy', () => {
    it('copies the pair’s copyValue and says so on the button and aloud', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      announce.mockClear()
      await renderList()

      await fireEvent.press(screen.getByRole('button', { name: 'Copy Commit' }))
      await settle()

      expect(mockSetStringAsync).toHaveBeenCalledWith('b7e1c04f9a2d')
      expect(screen.getByRole('button', { name: 'Copied Commit' })).toBeTruthy()
      expect(announce).toHaveBeenCalledWith('Copied')

      await act(async () => {
        jest.advanceTimersByTime(DWELL)
        await Promise.resolve()
      })
      expect(screen.getByRole('button', { name: 'Copy Commit' })).toBeTruthy()
    })

    it('says it through a polite live region under React Native Web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      announce.mockClear()
      await renderList()

      await fireEvent.press(screen.getByRole('button', { name: 'Copy Commit' }))
      await settle()

      const live = nth(
        nth(pairs(), -1).queryAll(
          (node) => node.props['aria-live'] === 'polite',
        ),
        0,
      )
      expect(spokenOf(live)).toEqual(['Copied'])
      expect(announce).not.toHaveBeenCalled()
    })

    // A `hitSlop` past the button would reach outside its cell, and Android
    // delivers no touch outside a view's parent.
    it('keeps the button’s 48dp target in the layout', async () => {
      await renderList()

      const cell = screen.getByTestId('key-value-list-copy')
      expect(look(cell).minHeight).toBe(TARGET_SIZE)
      expect(look(cell).justifyContent).toBe('center')
    })

    it('centres the value’s first line on the button beside the label', async () => {
      await renderList()
      await layOut(560, 60)

      const last = nth(items(), -1)
      expect(look(last).paddingTop).toBe(
        (TARGET_SIZE - LIGHT.typography.tFigureSmallLineHeight) / 2,
      )
      expect(look(nth(items(), 0)).paddingTop).toBeUndefined()
    })

    // A theme can set the figure role's line apart from the label's: each
    // value is centred by the line it is drawn in.
    it('centres a value by the line height of the role it is drawn in', async () => {
      await render(
        <ThemeScope theme={TALLER_FIGURES}>
          <KeyValueList items={COPIES} testID="list" />
        </ThemeScope>,
      )
      await settle()
      await layOut(560, 60, COPIES.length)

      expect(items().map((item) => look(item).paddingTop)).toEqual([
        (TARGET_SIZE - LIGHT.typography.tLabelLineHeight) / 2,
        (TARGET_SIZE - 28) / 2,
      ])
    })

    it('centres the value’s line on the button under a stacked label', async () => {
      await renderList()
      await layOut(240, 60)

      const last = nth(items(), -1)
      expect(look(last).paddingBottom).toBe(
        (TARGET_SIZE - LIGHT.typography.tFigureSmallLineHeight) / 2,
      )
      expect(look(nth(pairs(), -1)).alignItems).toBe('flex-end')
    })
  })

  describe('what it draws', () => {
    it('sets labels in ink-muted and values in ink at 13/18, regular', async () => {
      await renderList()

      const { colors, typography } = LIGHT
      for (const label of labels()) {
        expect(look(label)).toMatchObject({
          color: colors.inkMuted,
          fontSize: typography.tLabelSize,
          fontWeight: 400,
          lineHeight: typography.tLabelLineHeight,
        })
      }
      expect(look(nth(values(), 0))).toMatchObject({
        color: colors.ink,
        fontSize: typography.tLabelSize,
        fontWeight: 400,
        lineHeight: typography.tLabelLineHeight,
      })
    })

    it('sets a figure in t-figure-small with tabular figures', async () => {
      await renderList()

      const { typography } = LIGHT
      expect(look(nth(values(), 2))).toMatchObject({
        fontSize: typography.tFigureSmallSize,
        fontVariant: ['tabular-nums'],
        lineHeight: typography.tFigureSmallLineHeight,
      })
      expect(look(nth(values(), 0)).fontVariant).toBeUndefined()
    })

    it('sets the pairs 4dp apart, label and value 12dp, value and tag 8dp', async () => {
      await renderList()
      await layOut(560, 60)

      const { spacing } = LIGHT
      expect(look(screen.getByTestId('list')).rowGap).toBe(spacing.kansoXs)
      expect(look(nth(items(), 0)).columnGap).toBe(spacing.kansoMd)
      const content = nth(screen.getAllByTestId('key-value-list-content'), 1)
      expect(look(content)).toMatchObject({
        columnGap: spacing.kansoSm,
        flexWrap: 'wrap',
        rowGap: spacing.kansoXs,
      })
    })

    it('never cuts a label or a value short', async () => {
      atFontScale(2)
      await renderList()

      const all = screen.root?.queryAll((node) => node.type === 'Text') ?? []
      expect(all.length).toBeGreaterThan(0)
      for (const text of all) {
        expect(text.props.numberOfLines).toBeUndefined()
        expect(text.props.ellipsizeMode).toBeUndefined()
      }
    })

    it('draws an empty list as an empty root', async () => {
      await renderList({ items: [] })

      expect(screen.queryAllByTestId('key-value-list-pair')).toHaveLength(0)
      expect(screen.queryByTestId('key-value-list-ruler', HIDDEN)).toBeNull()
    })
  })

  describe('the label column', () => {
    it('is the widest label where that is between the floor and the cap', async () => {
      await renderList()
      await layOut(560, 120)

      for (const label of labels()) {
        expect(look(label).width).toBe(120)
      }
    })

    it('is at least 96dp, the canvas’s column', async () => {
      await renderList()
      await layOut(560, 40)

      for (const label of labels()) {
        expect(look(label).width).toBe(96)
      }
    })

    it('is at most 40% of the list, a label wider than that wrapping', async () => {
      await renderList()
      await layOut(400, 300)

      for (const label of labels()) {
        expect(look(label).width).toBe(160)
      }
    })
  })

  describe('beside and stacked', () => {
    it('sets each label beside its value at 286dp and past', async () => {
      await renderList()
      await layOut(286, 60)

      for (const item of items()) {
        expect(look(item).flexDirection).toBe('row')
      }
    })

    it('stacks each label above its value below 286dp, 12dp between pairs', async () => {
      await renderList()
      await layOut(285, 60)

      for (const item of items()) {
        expect(look(item).flexDirection).toBeUndefined()
      }
      for (const label of labels()) {
        expect(look(label).width).toBeUndefined()
      }
      expect(look(screen.getByTestId('list')).rowGap).toBe(
        LIGHT.spacing.kansoMd,
      )
    })

    // At twice the text, 22 times the list's 26dp text is 572dp, past the
    // 286dp floor, so a list that held its labels beside its values at the
    // default text stacks them.
    it('measures the breakpoint in its own text, at twice the text size', async () => {
      atFontScale(2)
      await renderList()
      await layOut(571, 60)
      for (const item of items()) {
        expect(look(item).flexDirection).toBeUndefined()
      }

      await layOut(572, 60)
      for (const item of items()) {
        expect(look(item).flexDirection).toBe('row')
      }
    })

    it('measures it in a theme’s larger text as well', async () => {
      await render(
        <ThemeScope theme={LARGER_LABEL}>
          <KeyValueList items={ITEMS} testID="list" />
        </ThemeScope>,
      )
      await settle()
      await layOut(560, 60)

      for (const item of items()) {
        expect(look(item).flexDirection).toBeUndefined()
      }
    })
  })

  describe('direction', () => {
    // A row of views follows the layout's direction, so with nothing placed
    // by `left` or `right` the list mirrors right to left on its own. Jest
    // lays nothing out; the mirrored layout is measured in Chromium, in
    // layout.browser.test.tsx.
    it('places nothing by left or right, its pairs rows of views', async () => {
      await renderList()
      await layOut(560, 60)

      for (const pair of pairs()) {
        expect(look(pair).flexDirection).toBe('row')
      }
      const own = [
        ...pairs(),
        ...items(),
        ...labels(),
        ...values(),
        ...screen.getAllByTestId('key-value-list-copy'),
      ]
      expect(own.length).toBeGreaterThan(0)
      const placed = own.filter(
        (node) =>
          look(node).left !== undefined || look(node).right !== undefined,
      )
      expect(placed).toHaveLength(0)
    })
  })

  describe('motion', () => {
    // The list draws nothing that moves, so reduced motion has nothing to
    // turn off.
    it('draws nothing that animates', async () => {
      await renderList()
      await layOut(560, 60)

      expect(
        screen.root?.queryAll((node) => node.props.layout !== undefined) ?? [],
      ).toHaveLength(0)
      expect(
        screen.root?.queryAll((node) => node.props.entering !== undefined) ??
          [],
      ).toHaveLength(0)
    })
  })

  describe('contrast, read from what is drawn', () => {
    it.each(SCHEMES)(
      'holds every label, value and the Copy button to 4.5:1 in %s',
      async (_, scheme, productTheme, theme) => {
        const { theme: resolved } = scopeFor(scheme, theme, productTheme)
        const grounds = [resolved.colors.paper, resolved.colors.kansoSurface]
        await render(
          <ThemeScope productTheme={productTheme} scheme={scheme} theme={theme}>
            <KeyValueList items={ITEMS} testID="list" />
          </ThemeScope>,
        )
        await settle()

        // Count the words before reading them, so a missing one fails.
        expect(labels()).toHaveLength(ITEMS.length)
        expect(values()).toHaveLength(ITEMS.length)
        const button = screen.getByText('Copy')
        const words = [...labels(), ...values(), button]

        for (const ground of grounds) {
          for (const word of words) {
            expect(contrastOf(look(word).color, ground)).toBeGreaterThanOrEqual(
              4.5,
            )
          }
        }
      },
    )
  })
})
