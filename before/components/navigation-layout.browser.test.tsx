/// <reference lib="dom" />
import type { ReactElement } from 'react'

import { AppRegistry, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import { PlusGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { AppBar } from './app-bar'
import { Breadcrumbs } from './breadcrumbs'
import { Tabs } from './tabs'

// AppBar's, Breadcrumbs' and Tabs' measurements, which need layout: the
// 56dp top bar and the page head under it, a crumb's 32dp target, and the
// tabs' 48dp height, the 24dp between one label and the next, an indicator
// as wide as its label under it, and a selected or pressed tab scrolled whole
// into a phone's width. Jest lays nothing out, so this is pinned here, in Chromium
// through `npm run test:storybook`, as
// src/components/feedback-layout.browser.test.tsx pins the feedback family.
// The run asks for reduced motion, so the indicator is measured where it
// rests.

type MountedApp = {
  readonly container: HTMLElement
  readonly root: undefined | { readonly unmount: () => void }
}

const mountedApps: MountedApp[] = []

// React Native Web's `runApplication`, which takes the element to render into
// and hands back the root, which React Native's types alone describe.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const runApplication = AppRegistry.runApplication.bind(
  AppRegistry,
) as unknown as (
  appKey: string,
  parameters: { readonly initialProps: object; readonly rootTag: HTMLElement },
) => MountedApp['root']

const PLUS = <PlusGlyph />

// More tabs than a phone's width holds at their labels' widths.
const SCROLLING = [
  'First item',
  'Second item',
  'Third item',
  'Fourth item',
  'Fifth item',
  'Sixth item',
]

afterEach(async () => {
  for (const { container, root } of mountedApps.splice(0)) {
    root?.unmount()
    container.remove()
  }
  await page.viewport(414, 896)
})

function boxOf(id: string) {
  return elementOf(id).getBoundingClientRect()
}

function elementNamed(role: string, name: string) {
  const found = [...document.querySelectorAll(`[role="${role}"]`)].find(
    (node) =>
      node.getAttribute('aria-label') === name ||
      node.textContent.trim() === name,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected a ${role} named ${name}`)
  }
  return found
}

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Waits `count` animation frames, one after another.
async function frames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await frames(count - 1)
}

async function mounted(name: string, element: ReactElement) {
  const container = document.createElement('div')
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => element)
  const root = runApplication(name, {
    initialProps: {},
    rootTag: container,
  })
  mountedApps.push({ container, root })
  await settled()
}

function roleNamed(role: string, name: string) {
  return elementNamed(role, name).getBoundingClientRect()
}

async function settled() {
  await document.fonts.ready
  await frames(6)
  await new Promise((resolve) => setTimeout(resolve, 400))
}

// The first element drawing `text` itself, a heading among them, which React
// Native Web draws as a heading element.
function textBox(text: string) {
  const found = [
    ...document.querySelectorAll('div, span, h1, h2, h3, h4, h5, h6'),
  ].find(
    (node) => node.childElementCount === 0 && node.textContent.startsWith(text),
  )
  if (found === undefined) {
    throw new Error(`expected ${text}`)
  }
  return found.getBoundingClientRect()
}

// The safe area an app bar reads, none, as the Storybook's canvas hands it.
const METRICS = {
  frame: { height: 896, width: 414, x: 0, y: 0 },
  insets: { bottom: 0, left: 0, right: 0, top: 0 },
}

// A phone's width, which every sample is drawn in.
const PHONE = { width: 360 }

// The six tabs in a phone's width, opened on `selected`.
async function mountedTabs(name: string, selected = 'First item') {
  await mounted(
    name,
    <ThemeScope scheme="light">
      <View style={PHONE}>
        <Tabs defaultSelectedKey={selected}>
          <Tabs.List aria-label="Sections" testID="list">
            {SCROLLING.map((label) => (
              <Tabs.Tab id={label} key={label}>
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      </View>
    </ThemeScope>,
  )
}

describe('AppBar', () => {
  it('is Kanso’s 56dp top bar at the small size', async () => {
    await mounted(
      'navigation-bar-sm',
      <ThemeScope scheme="light">
        <View style={PHONE}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <AppBar headline="Headline" leading={PLUS} size="sm" testID="bar" />
          </SafeAreaProvider>
        </View>
      </ThemeScope>,
    )

    expect(boxOf('bar').height).toBe(56)
  })

  it('sets the page head under the 56dp top bar at the medium size', async () => {
    await mounted(
      'navigation-bar-md',
      <ThemeScope scheme="light">
        <View style={PHONE}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <AppBar
              headline="Headline"
              leading={PLUS}
              size="md"
              subtitle="Supporting line"
              testID="bar"
            />
          </SafeAreaProvider>
        </View>
      </ThemeScope>,
    )

    const bar = boxOf('bar')
    expect(bar.height).toBeGreaterThanOrEqual(128)
    expect(textBox('Headline').top).toBeGreaterThanOrEqual(bar.top + 56)
    expect(textBox('Supporting line').top).toBeGreaterThan(
      textBox('Headline').top,
    )
  })

  it('draws a 1dp rule along its foot once scrolled', async () => {
    await mounted(
      'navigation-bar-scrolled',
      <ThemeScope scheme="light">
        <View style={PHONE}>
          <SafeAreaProvider initialMetrics={METRICS}>
            <AppBar headline="Headline" scrolled size="sm" testID="bar" />
          </SafeAreaProvider>
        </View>
      </ThemeScope>,
    )

    const rule = boxOf('app-bar-rule')
    expect(rule.height).toBe(1)
    expect(rule.bottom).toBe(boxOf('bar').bottom)
    expect(rule.width).toBe(boxOf('bar').width)
  })
})

describe('Breadcrumbs', () => {
  it('gives a crumb a target at least 32dp tall', async () => {
    await mounted(
      'navigation-crumbs',
      <ThemeScope scheme="light">
        <Breadcrumbs aria-label="Label">
          <Breadcrumbs.Item href="#first">First item</Breadcrumbs.Item>
          <Breadcrumbs.Item>Second item</Breadcrumbs.Item>
        </Breadcrumbs>
      </ThemeScope>,
    )

    expect(roleNamed('link', 'First item').height).toBeGreaterThanOrEqual(32)
  })
})

describe('Tabs', () => {
  it('draws 48dp tabs, the bar no taller than they are', async () => {
    await mountedTabs('navigation-tabs-height')

    expect(roleNamed('tab', 'First item').height).toBe(48)
    expect(boxOf('list').height).toBe(48)
  })

  it('sets 24dp between one label and the next', async () => {
    await mountedTabs('navigation-tabs-gap')

    expect(
      Math.round(textBox('Second item').left - textBox('First item').right),
    ).toBe(24)
  })

  it('lays the indicator under the selected label, as wide as it, on the bar’s foot', async () => {
    await mountedTabs('navigation-tabs-indicator')

    const indicator = boxOf('tabs-indicator')
    const label = textBox('First item')
    expect(indicator.height).toBe(3)
    expect(Math.round(indicator.left)).toBe(Math.round(label.left))
    expect(Math.round(indicator.width)).toBe(Math.round(label.width))
    expect(Math.round(indicator.bottom)).toBe(Math.round(boxOf('list').bottom))
  })

  it('scrolls a selected tab past the phone’s width whole into view', async () => {
    await mountedTabs('navigation-tabs-scroll', 'Fifth item')

    const list = boxOf('list')
    const tab = roleNamed('tab', 'Fifth item')
    expect(tab.left).toBeGreaterThanOrEqual(list.left)
    expect(tab.right).toBeLessThanOrEqual(list.right)
  })

  // The press is the element's own click, which React Native Web presses a
  // tab on and the browser scrolls nothing for, so what brings the tab into
  // view is the bar's own reveal. The last tab is pressed, so the reveal runs
  // to the bar's end. React Native Web reports layouts in whole points, so
  // the tab may end a fraction of one past the bar, which a pixel allows for.
  it('scrolls a pressed tab past the phone’s width whole into view', async () => {
    await mountedTabs('navigation-tabs-press')

    const list = boxOf('list')
    expect(roleNamed('tab', 'Sixth item').left).toBeGreaterThan(list.right)

    elementNamed('tab', 'Sixth item').click()
    await settled()

    const tab = roleNamed('tab', 'Sixth item')
    expect(
      elementNamed('tab', 'Sixth item').getAttribute('aria-selected'),
    ).toBe('true')
    expect(tab.left).toBeGreaterThanOrEqual(list.left)
    expect(tab.right).toBeLessThanOrEqual(list.right + 1)
  })
})
