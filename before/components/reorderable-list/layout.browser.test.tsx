/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { ReorderableListItem } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { ReorderableList } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// ReorderableList as laid out, which Jest cannot measure: each row 64px
// tall with its handle, name and two arrows in one line at a phone's width;
// each control in a 48px cell inside its row, the two arrow circles 8px
// apart; German's long names and twice the text wrapping inside the row
// rather than pushing the arrows out of it; and right to left, the handle at
// the right and the arrows at the left. In Chromium, through
// `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column.
const PHONE = 360

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'First item' },
  { id: 'second', label: 'Second item' },
  { id: 'third', label: 'Third item' },
]

const LONG: readonly ReorderableListItem[] = [
  { id: 'first', label: 'Benachrichtigungseinstellungen' },
  { id: 'second', label: 'Kalenderfreigabeberechtigungen' },
]

// What the list moves, which these checks never do.
function ignoreMove() {
  // Nothing moves here.
}

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function all(container: HTMLElement, testID: string) {
  return [...container.querySelectorAll(`[data-testid="${testID}"]`)].filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
}

function buttons(row: HTMLElement) {
  return [...row.querySelectorAll('[role="button"]')].filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
}

// Every element the list draws, inside the container's width.
function expectInside(container: HTMLElement) {
  const box = container.getBoundingClientRect()
  for (const node of container.querySelectorAll('*')) {
    const rect = node.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) {
      continue
    }
    expect(rect.left).toBeGreaterThanOrEqual(box.left - 0.5)
    expect(rect.right).toBeLessThanOrEqual(box.right + 0.5)
  }
}

function list({
  items = ROWS,
  locale = 'en-US',
  rtl = false,
  theme = NO_THEME,
}: {
  readonly items?: readonly ReorderableListItem[]
  readonly locale?: string
  readonly rtl?: boolean
  readonly theme?: KuiTheme
}) {
  return (
    <ThemeScope theme={theme}>
      <I18nProvider locale={locale}>
        <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
          <ReorderableList
            aria-label="Order"
            items={items}
            onMove={ignoreMove}
          />
        </View>
      </I18nProvider>
    </ThemeScope>
  )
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

function rectOf(node: Element | undefined) {
  if (node === undefined) {
    throw new Error('expected an element')
  }
  return node.getBoundingClientRect()
}

// Frames for React Native Web to lay the list out.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 4; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

describe('ReorderableList in Chromium', () => {
  it('draws each row 64px tall with its controls in one line', async () => {
    const container = await mounted('rl-phone', list({}))
    const rows = all(container, 'reorderable-list-row')
    expect(rows).toHaveLength(ROWS.length)

    for (const row of rows) {
      const box = rectOf(row)
      expect(Math.round(box.height)).toBe(64)
      const handle = rectOf(
        row.querySelector('[data-testid="reorderable-list-handle"]') ??
          undefined,
      )
      const name = rectOf(
        row.querySelector('[data-testid="reorderable-list-name"]') ?? undefined,
      )
      const up = rectOf(buttons(row).at(0))
      const down = rectOf(buttons(row).at(1))
      // In order along the line: the handle, the name, then the arrows.
      expect(handle.right).toBeLessThanOrEqual(name.left)
      expect(name.right).toBeLessThanOrEqual(up.left)
      expect(up.right).toBeLessThanOrEqual(down.left)
      // The arrows' circles are 40px, in 48px cells: 8px apart.
      expect(Math.round(up.width)).toBe(40)
      expect(Math.round(down.left - up.right)).toBe(8)
    }
    expectInside(container)
  })

  it('holds each control’s 48px target inside its row', async () => {
    const container = await mounted('rl-targets', list({}))

    for (const row of all(container, 'reorderable-list-row')) {
      const box = rectOf(row)
      const cells = [
        row.querySelector('[data-testid="reorderable-list-handle"]'),
        ...buttons(row).map((button) => button.parentElement),
      ]
      expect(cells).toHaveLength(3)
      for (const cell of cells) {
        const rect = rectOf(cell ?? undefined)
        expect(Math.round(rect.width)).toBe(48)
        expect(Math.round(rect.height)).toBe(48)
        expect(rect.top).toBeGreaterThanOrEqual(box.top - 0.5)
        expect(rect.bottom).toBeLessThanOrEqual(box.bottom + 0.5)
      }
    }
  })

  it('wraps German’s long names inside the row, keeping the arrows', async () => {
    const container = await mounted(
      'rl-long',
      list({ items: LONG, locale: 'de-DE' }),
    )

    for (const row of all(container, 'reorderable-list-row')) {
      const name = rectOf(
        row.querySelector('[data-testid="reorderable-list-name"]') ?? undefined,
      )
      const up = rectOf(buttons(row).at(0))
      expect(name.right).toBeLessThanOrEqual(up.left)
      expect(Math.round(up.width)).toBe(40)
    }
    expectInside(container)
  })

  it('grows each row to hold twice the text, cutting nothing', async () => {
    const container = await mounted('rl-large', list({ theme: LARGE_TEXT }))

    for (const row of all(container, 'reorderable-list-row')) {
      const box = rectOf(row)
      expect(box.height).toBeGreaterThan(64)
      for (const word of row.querySelectorAll(
        '[data-testid="reorderable-list-name"], [data-testid="reorderable-list-position"]',
      )) {
        const rect = rectOf(word)
        expect(rect.bottom).toBeLessThanOrEqual(box.bottom + 0.5)
        expect(word.scrollWidth).toBeLessThanOrEqual(word.clientWidth + 1)
      }
    }
    expectInside(container)
  })

  it('puts the handle at the right and the arrows at the left, right to left', async () => {
    const container = await mounted(
      'rl-rtl',
      list({
        items: [
          { id: 'first', label: 'العنصر الأول' },
          { id: 'second', label: 'العنصر الثاني' },
        ],
        locale: 'ar-EG',
        rtl: true,
      }),
    )

    for (const row of all(container, 'reorderable-list-row')) {
      const handle = rectOf(
        row.querySelector('[data-testid="reorderable-list-handle"]') ??
          undefined,
      )
      const name = rectOf(
        row.querySelector('[data-testid="reorderable-list-name"]') ?? undefined,
      )
      const arrows = buttons(row).map((button) => rectOf(button))
      expect(handle.left).toBeGreaterThanOrEqual(name.right)
      for (const arrow of arrows) {
        expect(arrow.right).toBeLessThanOrEqual(name.left)
      }
    }
    expectInside(container)
  })
})
