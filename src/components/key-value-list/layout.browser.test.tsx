/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { KeyValueListItem } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { KeyValueList } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'
import { Tag } from '../tag'

// KeyValueList as laid out, which Jest cannot measure: the labels in one
// column beside their values at a phone's width, every label as wide as the
// widest; stacked in a card narrower than the breakpoint and at twice the
// text; German's long labels wrapping at the column's 40% cap rather than
// cut short; the Copy button's 48px target inside the pair; and right to
// left, the labels at the right and the Copy button at the left. In Chromium,
// through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column, and a card narrower than the breakpoint.
const PHONE = 360
const NARROW = 240

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const BUILD: readonly KeyValueListItem[] = [
  { isFigure: true, label: 'Version', value: '2.8.1' },
  {
    label: 'Expires',
    tag: <Tag tone="caution">Expires in 9 days</Tag>,
    value: '2026-12-14',
  },
  { label: 'Licence', value: 'MIT' },
  {
    copyValue: 'b7e1c04f9a2d',
    isFigure: true,
    label: 'Commit',
    value: 'b7e1c04f9a2d',
  },
]

const LONG: readonly KeyValueListItem[] = [
  { label: 'Zugriff', value: 'Lesen und ändern' },
  { label: 'Berechtigungen für Projekte', value: 'Lesen, Dateien' },
  { label: 'Zuletzt verwendet', value: 'Heute, 14:05' },
]

// A card just wider than the breakpoint, where a value and its Tag, about
// 230px together, no longer fit on one line beside the label column.
const TIGHT = 300

// A value long enough to wrap beside the label column at a phone's width.
const LONG_VALUE = 'Read and change, '.repeat(6).trim()

const WRAPPING: readonly KeyValueListItem[] = [
  {
    label: 'Expires',
    tag: (
      <Tag testID="tag" tone="caution">
        Expires in 9 days
      </Tag>
    ),
    value: 'Read and change',
  },
]

const LONG_BESIDE: readonly KeyValueListItem[] = [
  {
    label: 'Access',
    tag: <Tag tone="caution">Expires in 9 days</Tag>,
    value: LONG_VALUE,
  },
  { copyValue: LONG_VALUE, label: 'Scope', value: LONG_VALUE },
]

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

// Every element the list draws, inside the container's width: not the
// copies the measure reads, which nobody sees.
function expectInside(container: HTMLElement) {
  const box = container.getBoundingClientRect()
  for (const node of container.querySelectorAll('*')) {
    if (node.closest('[data-testid="key-value-list-ruler"]') !== null) {
      continue
    }
    const rect = node.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) {
      continue
    }
    expect(rect.left).toBeGreaterThanOrEqual(box.left - 0.5)
    expect(rect.right).toBeLessThanOrEqual(box.right + 0.5)
  }
}

function list({
  items = BUILD,
  locale = 'en-US',
  rtl = false,
  theme = NO_THEME,
}: {
  readonly items?: readonly KeyValueListItem[]
  readonly locale?: string
  readonly rtl?: boolean
  readonly theme?: KuiTheme
}) {
  return (
    <ThemeScope theme={theme}>
      <I18nProvider locale={locale}>
        <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
          <KeyValueList items={items} />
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

function only(nodes: readonly HTMLElement[]) {
  const node = nodes.at(0)
  if (node === undefined || nodes.length !== 1) {
    throw new Error(`expected one element, got ${String(nodes.length)}`)
  }
  return node
}

function rectOf(node: HTMLElement | undefined) {
  if (node === undefined) {
    throw new Error('expected an element')
  }
  return node.getBoundingClientRect()
}

// Frames for React Native Web to lay the list out, measure its labels and
// draw the layout they ask for.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 8; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

describe('KeyValueList in Chromium', () => {
  it('sets every label beside its value at a phone’s width, in one column', async () => {
    const container = await mounted('kvl-beside', list({}))
    const labels = all(container, 'key-value-list-label')
    const values = all(container, 'key-value-list-value')
    expect(labels).toHaveLength(BUILD.length)
    const lefts = new Set(labels.map((label) => Math.round(rectOf(label).left)))
    const widths = new Set(
      labels.map((label) => Math.round(rectOf(label).width)),
    )
    expect(lefts.size).toBe(1)
    expect(widths.size).toBe(1)
    expect([...widths][0]).toBeGreaterThanOrEqual(96)
    for (const [index, value] of values.entries()) {
      expect(rectOf(value).left).toBeGreaterThanOrEqual(
        rectOf(labels[index]).right + 12 - 0.5,
      )
      expect(
        Math.abs(rectOf(value).top - rectOf(labels[index]).top),
      ).toBeLessThan(24)
    }
    expectInside(container)
  })

  it('stacks each label above its value in a card narrower than the breakpoint', async () => {
    const container = await mounted('kvl-narrow', list({}), NARROW)
    const labels = all(container, 'key-value-list-label')
    const values = all(container, 'key-value-list-value')
    for (const [index, value] of values.entries()) {
      expect(rectOf(value).top).toBeGreaterThanOrEqual(
        rectOf(labels[index]).bottom - 0.5,
      )
      expect(Math.round(rectOf(value).left)).toBe(
        Math.round(rectOf(labels[index]).left),
      )
    }
    expectInside(container)
  })

  it('stacks at twice the text at a phone’s width, cutting nothing short', async () => {
    const container = await mounted('kvl-large', list({ theme: LARGE_TEXT }))
    const labels = all(container, 'key-value-list-label')
    const values = all(container, 'key-value-list-value')
    for (const [index, value] of values.entries()) {
      expect(rectOf(value).top).toBeGreaterThanOrEqual(
        rectOf(labels[index]).bottom - 0.5,
      )
    }
    for (const text of [...labels, ...values]) {
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 1)
      expect(text.scrollHeight).toBeLessThanOrEqual(text.clientHeight + 1)
    }
    expectInside(container)
  })

  it('caps the label column at 40% of the list, a longer label wrapping whole', async () => {
    const container = await mounted(
      'kvl-long',
      list({ items: LONG, locale: 'de-DE' }),
    )
    const labels = all(container, 'key-value-list-label')
    for (const label of labels) {
      expect(rectOf(label).width).toBeLessThanOrEqual(PHONE * 0.4 + 0.5)
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1)
    }
    // "Berechtigungen für Projekte" is wider than the cap, so it wraps at a
    // space onto a second line. Each word fits, so none is broken.
    expect(rectOf(labels[1]).height).toBeGreaterThan(rectOf(labels[0]).height)
    expectInside(container)
  })

  it('keeps the Copy button’s 48px target inside its pair, the value’s line on it', async () => {
    const container = await mounted('kvl-copy', list({}))
    const cell = rectOf(only(all(container, 'key-value-list-copy')))
    expect(cell.height).toBeGreaterThanOrEqual(47.5)
    const pair = rectOf(all(container, 'key-value-list-pair').at(-1))
    expect(cell.top).toBeGreaterThanOrEqual(pair.top - 0.5)
    expect(cell.bottom).toBeLessThanOrEqual(pair.bottom + 0.5)
    const value = rectOf(all(container, 'key-value-list-value').at(-1))
    expect(
      Math.abs((value.top + value.bottom) / 2 - (cell.top + cell.bottom) / 2),
    ).toBeLessThanOrEqual(1)
    expectInside(container)
  })

  it('sets the labels at the right and the Copy button at the left, right to left', async () => {
    const container = await mounted(
      'kvl-rtl',
      list({ locale: 'ar-EG', rtl: true }),
    )
    const label = rectOf(all(container, 'key-value-list-label').at(-1))
    const value = rectOf(all(container, 'key-value-list-value').at(-1))
    const copy = rectOf(only(all(container, 'key-value-list-copy')))
    expect(label.left).toBeGreaterThan(value.left)
    expect(value.left).toBeGreaterThan(copy.left)
    expectInside(container)
  })

  it('wraps a Tag under its value at a tight width, at the value’s start', async () => {
    const container = await mounted(
      'kvl-tag-wrap',
      list({ items: WRAPPING }),
      TIGHT,
    )
    const value = rectOf(only(all(container, 'key-value-list-value')))
    const tag = rectOf(only(all(container, 'tag')))
    const label = rectOf(only(all(container, 'key-value-list-label')))
    // Still beside the label, not stacked.
    expect(value.left).toBeGreaterThan(label.right)
    expect(Math.round(tag.left)).toBe(Math.round(value.left))
    expect(Math.round(tag.top - value.bottom)).toBe(4)
    expectInside(container)
  })

  it('keeps each label on the first line of a long wrapped value', async () => {
    const container = await mounted(
      'kvl-long-value',
      list({ items: LONG_BESIDE }),
    )
    const labels = all(container, 'key-value-list-label')
    const values = all(container, 'key-value-list-value')
    expect(values).toHaveLength(LONG_BESIDE.length)
    for (const [index, value] of values.entries()) {
      const box = rectOf(value)
      const label = rectOf(labels[index])
      // The value wraps over several lines; the label sits on its first.
      expect(box.height).toBeGreaterThan(label.height * 2)
      expect(Math.abs(label.top - box.top)).toBeLessThanOrEqual(1)
    }
    expectInside(container)
  })
})
