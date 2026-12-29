/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { KuiTheme } from '../../tokens/defaults'

import { BarChart } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// BarChart as laid out, which Jest cannot measure: a week in columns at a
// phone's width, side by side with every bar at most 28px wide; the same week
// in rows at twice the text, and with long labels, each bar its share and
// nothing past the chart;
// the goal rule at a met bar's top; and right to left, the first item at the
// right. In Chromium, through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column.
const PHONE = 360

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const WEEK = [
  { label: 'Su', value: 0 },
  { label: 'Mo', value: 100 },
  { label: 'Tu', value: 125 },
  { label: 'We', value: 75 },
  { label: 'Th', value: 100 },
  { label: 'Fr', value: 50 },
  { isCurrent: true, label: 'Today', value: 72 },
]

const LONG_WEEK = [
  { label: 'Sonntag', value: 0 },
  { label: 'Montag', value: 100 },
  { label: 'Dienstag', value: 125 },
  { label: 'Mittwoch', value: 75 },
  { label: 'Donnerstag', value: 100 },
  { label: 'Freitag', value: 50 },
  { isCurrent: true, label: 'Heute', value: 72 },
]

const GOAL = { label: '100 min goal', metLabel: 'Goal met', value: 100 }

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

function chart({
  items = WEEK,
  locale = 'en-US',
  rtl = false,
  theme = NO_THEME,
}: {
  readonly items?: typeof WEEK
  readonly locale?: string
  readonly rtl?: boolean
  readonly theme?: KuiTheme
}) {
  return (
    <ThemeScope theme={theme}>
      <I18nProvider locale={locale}>
        <View {...(rtl ? RIGHT_TO_LEFT : LEFT_TO_RIGHT)}>
          <BarChart goal={GOAL} items={items} label="Minutes read" />
        </View>
      </I18nProvider>
    </ThemeScope>
  )
}

// Every element the chart draws, inside the container's width: not the
// copies the measure reads, which nobody sees, nor a rule's dashes, which
// the rule clips.
function expectInside(container: HTMLElement) {
  const box = container.getBoundingClientRect()
  for (const node of container.querySelectorAll('*')) {
    if (
      node.closest(
        '[data-testid="bar-chart-ruler"], [data-testid="bar-chart-dash"]',
      ) !== null
    ) {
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

// Frames for React Native Web to lay the chart out, measure its words and
// draw the form they ask for.
async function settled() {
  await document.fonts.ready
  for (let frame = 0; frame < 8; frame += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after another
    await nextFrame()
  }
}

function tops(nodes: readonly HTMLElement[]) {
  return nodes.map((node) => Math.round(node.getBoundingClientRect().top))
}

describe('BarChart in Chromium', () => {
  it('draws a week as columns side by side at a phone’s width, each bar at most 28px wide', async () => {
    const container = await mounted('bar-chart-columns', chart({}))
    const items = all(container, 'bar-chart-item')
    expect(items).toHaveLength(WEEK.length)
    expect(new Set(tops(items)).size).toBe(1)
    expect(items.map((item) => item.tagName)).toEqual(WEEK.map(() => 'LI'))
    for (const bar of all(container, 'bar-chart-bar')) {
      expect(bar.getBoundingClientRect().width).toBeLessThanOrEqual(28.5)
    }
    expectInside(container)
  })

  it('draws the goal rule at the top of a bar that met it exactly', async () => {
    const container = await mounted('bar-chart-goal', chart({}))
    const rule = all(container, 'bar-chart-goal').at(0)
    const met = all(container, 'bar-chart-bar').at(1)
    if (rule === undefined || met === undefined) {
      throw new Error('expected the rule and the bar')
    }
    expect(rule.getBoundingClientRect().top).toBeCloseTo(
      met.getBoundingClientRect().top - 1,
      0,
    )
  })

  it('turns into rows at twice the text, and with long labels, nothing past the chart', async () => {
    for (const [name, items, locale, theme] of [
      ['bar-chart-large', WEEK, 'en-US', LARGE_TEXT],
      ['bar-chart-long', LONG_WEEK, 'de-DE', NO_THEME],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one chart at a time
      const container = await mounted(name, chart({ items, locale, theme }))
      const drawn = all(container, 'bar-chart-item')
      expect(drawn).toHaveLength(WEEK.length)
      const rows = tops(drawn)
      for (let index = 1; index < rows.length; index += 1) {
        expect(rows[index]).toBeGreaterThan(rows[index - 1] ?? 0)
      }
      const bars = all(container, 'bar-chart-bar')
      for (const bar of bars) {
        expect(bar.getBoundingClientRect().height).toBeCloseTo(16, 0)
      }
      // Each bar its share of the longest, 125, which runs well past a
      // column's 28px.
      const lengths = bars.map((bar) => bar.getBoundingClientRect().width)
      const longest = Math.max(...lengths)
      expect(longest).toBeGreaterThan(56)
      // Within a pixel of its share; a zero draws a stub instead.
      expect(
        items.map(
          ({ value }, index) =>
            value === 0 ||
            Math.abs((lengths[index] ?? 0) - (longest * value) / 125) < 1,
        ),
      ).toEqual(items.map(() => true))
      expectInside(container)
    }
  })

  it('draws the first item at the right, right to left', async () => {
    const container = await mounted(
      'bar-chart-rtl',
      chart({ locale: 'ar-EG', rtl: true }),
    )
    const items = all(container, 'bar-chart-item')
    const first = items.at(0)?.getBoundingClientRect()
    const last = items.at(-1)?.getBoundingClientRect()
    if (first === undefined || last === undefined) {
      throw new Error('expected the items')
    }
    expect(first.left).toBeGreaterThan(last.left)
  })
})
