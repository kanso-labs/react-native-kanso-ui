/// <reference lib="dom" />
import type { ReactElement } from 'react'

import { AppRegistry, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import { PlusGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { Button } from './button'
import { Menu } from './menu'
import { NavigationBar } from './navigation-bar'
import { NavigationPane } from './navigation-pane'

// Menu's, NavigationBar's and NavigationPane's measurements, which need
// layout: the bar's 72dp, its equal columns, each pill 56dp by 32dp with its
// label under it, the same form in a wide window, the pane's 248dp and its
// 44dp rows, their labels on one column whatever a row holds, a count at the
// row's end before its figure, and a menu's items at least the 48dp touch
// target. Jest lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`, as src/components/feedback-layout.browser.test.tsx
// pins the feedback family. The run asks for reduced motion, so the pill's
// fill is measured where it rests.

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

// The safe area a bar reads, none, as the Storybook's canvas hands it.
const METRICS = {
  frame: { height: 896, width: 414, x: 0, y: 0 },
  insets: { bottom: 0, left: 0, right: 0, top: 0 },
}

// A phone's width, and a wide window's.
const PHONE = { width: 360 }
const WIDE = { width: 1024 }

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

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// The first pill's fill, which covers the pill it sits in.
function firstPill() {
  return boxOf('navigation-fill')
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

// A bar of `count` destinations in a window of `width`.
async function mountedBar(name: string, width: object, count = 3) {
  const labels = ['First', 'Second', 'Third', 'Fourth', 'Fifth'].slice(0, count)
  await mounted(
    name,
    <ThemeScope scheme="light">
      <View style={width}>
        <SafeAreaProvider initialMetrics={METRICS}>
          <NavigationBar selectedRoute="/First" testID="bar">
            {labels.map((label) => (
              <NavigationBar.Item href={`/${label}`} icon={PLUS} key={label}>
                {label}
              </NavigationBar.Item>
            ))}
          </NavigationBar>
        </SafeAreaProvider>
      </View>
    </ThemeScope>,
  )
}

function roleNamed(role: string, name: string) {
  const found = [...document.querySelectorAll(`[role="${role}"]`)].find(
    (node) =>
      node.getAttribute('aria-label') === name ||
      node.textContent.trim() === name,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected a ${role} named ${name}`)
  }
  return found.getBoundingClientRect()
}

async function settled() {
  await document.fonts.ready
  await frames(6)
  await new Promise((resolve) => setTimeout(resolve, 400))
}

// The first element drawing `text` itself.
function textBox(text: string) {
  const found = [...document.querySelectorAll('div, span')].find(
    (node) => node.childElementCount === 0 && node.textContent === text,
  )
  if (found === undefined) {
    throw new Error(`expected ${text}`)
  }
  return found.getBoundingClientRect()
}

describe('NavigationBar', () => {
  it('is 72dp tall, its destinations equal columns of what its 4dp ends leave', async () => {
    await mountedBar('destinations-bar', PHONE)

    const bar = boxOf('bar')
    expect(bar.height).toBe(72)
    const columns = ['First', 'Second', 'Third'].map((name) =>
      roleNamed('tab', name),
    )
    for (const column of columns) {
      expect(column.width).toBeCloseTo((360 - 8) / 3, 1)
      expect(column.height).toBeGreaterThanOrEqual(48)
    }
    expect(columns[0]?.left).toBe(bar.left + 4)
  })

  it('puts each pill 8dp below the bar’s top, 56dp by 32dp, its label 4dp under it', async () => {
    await mountedBar('destinations-pill', PHONE)

    const bar = boxOf('bar')
    const pill = firstPill()
    expect(pill.width).toBe(56)
    expect(pill.height).toBe(32)
    expect(pill.top).toBe(bar.top + 8)
    expect(textBox('First').top).toBe(pill.bottom + 4)
  })

  it('gives five destinations on a phone a target at least 48dp each way', async () => {
    await mountedBar('destinations-five', PHONE, 5)

    for (const name of ['First', 'Second', 'Third', 'Fourth', 'Fifth']) {
      const tab = roleNamed('tab', name)
      expect(tab.width).toBeGreaterThanOrEqual(48)
      expect(tab.height).toBeGreaterThanOrEqual(48)
    }
  })

  it('keeps its form in a wide window, the label under the pill', async () => {
    await page.viewport(1024, 768)
    await mountedBar('destinations-wide', WIDE)

    const pill = firstPill()
    expect(boxOf('bar').height).toBe(72)
    expect(textBox('First').top).toBeGreaterThan(pill.bottom)
  })
})

describe('NavigationPane', () => {
  it('is 248dp wide, its rows 44dp tall and 4dp apart', async () => {
    await mounted(
      'destinations-pane',
      <ThemeScope scheme="light">
        <NavigationPane aria-label="Label" selectedRoute="/first" testID="pane">
          <NavigationPane.Item href="/first" icon={PLUS}>
            First item
          </NavigationPane.Item>
          <NavigationPane.Item href="/second" icon={PLUS}>
            Second item
          </NavigationPane.Item>
        </NavigationPane>
      </ThemeScope>,
    )

    expect(boxOf('pane').width).toBe(248)
    const first = roleNamed('link', 'First item')
    const second = roleNamed('link', 'Second item')
    expect(first.height).toBe(44)
    expect(second.height).toBe(44)
    expect(second.top - first.bottom).toBe(4)
    expect(first.width).toBe(248 - 24)
  })

  it('keeps every label on one column, a count at the row’s end before its figure', async () => {
    await mounted(
      'destinations-pane-count',
      <ThemeScope scheme="light">
        <NavigationPane aria-label="Label" selectedRoute="/first">
          <NavigationPane.Item href="/first" icon={PLUS}>
            First item
          </NavigationPane.Item>
          <NavigationPane.Item
            badge={3}
            badgeLabel="3 new"
            href="/second"
            icon={PLUS}
            trailing="+01"
          >
            Second item
          </NavigationPane.Item>
        </NavigationPane>
      </ThemeScope>,
    )

    const row = roleNamed('link', 'Second item 3 new +01')
    const label = textBox('Second item')
    const count = boxOf('navigation-count')
    const figure = textBox('+01')
    expect(label.left).toBe(textBox('First item').left)
    expect(count.left).toBeGreaterThan(label.left)
    expect(figure.left).toBeGreaterThanOrEqual(count.right)
    expect(figure.right).toBeCloseTo(row.right - 12, 0)
  })
})

describe('Menu', () => {
  it('draws its items at least the 48dp touch target, on a surface 220dp to 280dp wide', async () => {
    await mounted(
      'destinations-menu',
      <ThemeScope scheme="light">
        <View style={PHONE}>
          <Menu defaultOpen>
            <Button>Open</Button>
            <Menu.Content testID="panel">
              <Menu.Item id="first">First item</Menu.Item>
              <Menu.Item id="second" isCritical>
                Second item
              </Menu.Item>
            </Menu.Content>
          </Menu>
        </View>
      </ThemeScope>,
    )

    const surface = boxOf('panel')
    expect(surface.width).toBeGreaterThanOrEqual(220)
    expect(surface.width).toBeLessThanOrEqual(280)
    for (const name of ['First item', 'Second item']) {
      expect(roleNamed('menuitem', name).height).toBeGreaterThanOrEqual(48)
    }
  })
})
