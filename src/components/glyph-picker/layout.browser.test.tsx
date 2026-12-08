/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { KuiTheme } from '../../tokens/defaults'

import { GlyphPicker } from '.'
import {
  CalendarGlyph,
  CheckGlyph,
  ClockGlyph,
  InfoGlyph,
  PersonGlyph,
  PlusGlyph,
  SearchGlyph,
  WarningGlyph,
} from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// GlyphPicker as laid out, which Jest cannot measure: 48px cells 8px apart,
// wrapping into rows at a phone's width and on one row at a tablet's; the
// glyph centred at 24px; the choice ring inside the cell's edge and the focus
// ring outside it; the cells keeping their size at twice the text; and right
// to left, the first cell at the right. In Chromium, through
// `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column and a tablet's.
const PHONE = 360
const TABLET = 768

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The cells, in reading order.
function cellsIn(container: HTMLElement) {
  const cells = [...container.querySelectorAll('[role="radio"]')].filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  expect(cells).toHaveLength(8)
  return cells
}

// A `#rrggbb` colour as the browser computes it, `rgb(r, g, b)`.
function computedOf(hex: string) {
  const channels = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  )
  return `rgb(${channels.join(', ')})`
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = PHONE) {
  const container = document.createElement('div')
  container.style.width = `${String(width)}px`
  document.body.append(container)
  containers.push(container)
  AppRegistry.registerComponent(name, () => () => element)
  AppRegistry.runApplication(name, {
    initialProps: {},
    // React Native Web takes the element to render into where React Native
    // takes a native root's tag, which its types alone describe.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    rootTag: container as unknown as RootTag,
  })
  await settled()

  return container
}

async function nextFrame() {
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

// Eight glyphs, the first chosen: 8 × 48 + 7 × 8 is 440px, past a phone's
// column and inside a tablet's.
function picker({
  rtl = false,
  theme = NO_THEME,
}: {
  readonly rtl?: boolean
  readonly theme?: KuiTheme
} = {}) {
  return (
    <ThemeScope theme={theme}>
      <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
        <GlyphPicker aria-label="Glyph" defaultValue="person">
          <GlyphPicker.Item label="Person" value="person">
            <PersonGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Calendar" value="calendar">
            <CalendarGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Clock" value="clock">
            <ClockGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Search" value="search">
            <SearchGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Info" value="info">
            <InfoGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Warning" value="warning">
            <WarningGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Check" value="check">
            <CheckGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Plus" value="plus">
            <PlusGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>
      </View>
    </ThemeScope>
  )
}

// The distinct tops of the cells, one per row.
function rowsOf(cells: readonly HTMLElement[]) {
  return new Set(
    cells.map((cell) => Math.round(cell.getBoundingClientRect().top)),
  ).size
}

// Frames for React Native Web to apply the styles a render set.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 4; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

describe('GlyphPicker in Chromium', () => {
  it('draws 48px cells 8px apart, wrapping at a phone’s width and on one row at a tablet’s', async () => {
    const phone = cellsIn(await mounted('glyphs-phone', picker()))
    for (const cell of phone) {
      const box = cell.getBoundingClientRect()
      expect(box.width).toBe(48)
      expect(box.height).toBe(48)
    }
    const gap =
      (phone.at(1)?.getBoundingClientRect().left ?? 0) -
      (phone.at(0)?.getBoundingClientRect().right ?? 0)
    expect(gap).toBe(8)
    expect(rowsOf(phone)).toBe(2)

    const tablet = cellsIn(await mounted('glyphs-tablet', picker(), TABLET))
    expect(rowsOf(tablet)).toBe(1)
  })

  it('centres the glyph at 24px, and rings the chosen cell inside its edge', async () => {
    const ringCells = cellsIn(await mounted('glyphs-ring', picker()))
    const chosen = ringCells.at(0)
    const other = ringCells.at(1)
    if (chosen === undefined || other === undefined) {
      throw new TypeError('expected two cells')
    }
    const cell = chosen.getBoundingClientRect()
    const svg = chosen.querySelector('svg')?.getBoundingClientRect()
    expect(svg?.width).toBe(24)
    expect(svg?.height).toBe(24)
    expect((svg?.left ?? 0) - cell.left).toBe(12)
    expect((svg?.top ?? 0) - cell.top).toBe(12)

    const ringed = [...chosen.querySelectorAll('div')].filter(
      (node) => getComputedStyle(node).borderTopWidth === '2px',
    )
    expect(ringed).toHaveLength(1)
    const ring = ringed.at(0)?.getBoundingClientRect()
    expect(ring).toMatchObject({
      height: cell.height,
      left: cell.left,
      top: cell.top,
      width: cell.width,
    })
    expect(
      [...other.querySelectorAll('div')].filter(
        (node) => getComputedStyle(node).borderTopWidth === '2px',
      ),
    ).toHaveLength(0)
  })

  it('draws the focus ring 2px outside the cell, beside the choice ring', async () => {
    const focused = cellsIn(await mounted('glyphs-focus', picker())).at(0)
    if (focused === undefined) {
      throw new TypeError('expected a cell')
    }
    focused.focus({ focusVisible: true })
    await settled()

    const style = getComputedStyle(focused)
    const { focusRing, ink } = scopeFor('light', {}).theme.colors
    expect(style.outlineWidth).toBe('2px')
    expect(style.outlineOffset).toBe('2px')
    expect(style.outlineStyle).toBe('solid')
    expect(style.outlineColor).toBe(computedOf(focusRing))

    // The chosen cell keeps its ring inside its edge beside the focus ring.
    const rings = [...focused.querySelectorAll('div')].filter(
      (node) => getComputedStyle(node).borderTopWidth === '2px',
    )
    expect(rings).toHaveLength(1)
    expect(getComputedStyle(rings[0] ?? focused).borderTopColor).toBe(
      computedOf(ink),
    )
  })

  it('keeps its cells and glyphs at their size at twice the text', async () => {
    const cells = cellsIn(
      await mounted('glyphs-large', picker({ theme: LARGE_TEXT })),
    )
    for (const cell of cells) {
      expect(cell.getBoundingClientRect().width).toBe(48)
      expect(cell.querySelector('svg')?.getBoundingClientRect().width).toBe(24)
    }
  })

  it('runs the rows from the right, right to left', async () => {
    const container = await mounted('glyphs-rtl', picker({ rtl: true }))
    const cells = cellsIn(container)
    const first = cells.at(0)
    const second = cells.at(1)
    const group = container.querySelector('[role="radiogroup"]')
    const right = group?.getBoundingClientRect().right ?? 0

    expect(first?.getBoundingClientRect().right).toBe(right)
    expect(second?.getBoundingClientRect().right ?? 0).toBeLessThan(
      first?.getBoundingClientRect().left ?? 0,
    )
  })
})
