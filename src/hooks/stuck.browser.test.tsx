// @ts-nocheck
/// <reference lib="dom" />
import type { ReactNode } from 'react'

import { composeStories } from '@storybook/react'
import { Fragment, useEffect, useState } from 'react'
import { AppRegistry, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AppBarProps } from '../components/app-bar'

import { AppBar } from '../components/app-bar'
import * as stories from '../components/app-bar/index.stories'
import { Link } from '../components/link'
import { chromiumNameOf } from '../testing/chromium'
import { ThemeScope } from '../theme-scope'
import { useAppBarCollapse } from './useAppBarCollapse'

// What an app bar that collapses with the scroll does to its screen, which
// needs layout, so it is measured in Chromium through `npm run test:storybook`:
// the content stays right under the bar's foot at every offset, the scroll
// view never changes size, and a screen that only just overflows can still
// collapse the bar whole. So is what a press meets where the bar's head is and
// was, and what the keyboard reaches. A device's own scroll is read on a
// device.

const SCREEN = { height: 600, width: 360 }
const FILL = { flex: 1 }
// The bar of 162dp, a subtitle's, and the 56dp it collapses to.
const EXPANDED = 162
const TOP_BAR = 56

const METRICS = {
  frame: { height: 600, width: 360, x: 0, y: 0 },
  insets: { bottom: 0, left: 0, right: 0, top: 0 },
}

type Mounted = {
  readonly container: HTMLElement
  readonly root: undefined | { readonly unmount: () => void }
}

type ScreenProps = {
  /** The bar's own props, over a headline and a subtitle of words. */
  readonly bar?: Partial<AppBarProps>
  /** How tall the content is, without the bar's room. */
  readonly content: number
  /** Whether the screen leaves the bar's room. */
  readonly inset?: boolean
}

const { CollapsingScrolled } = composeStories(stories)

const drawn: Mounted[] = []

// React Native Web's `runApplication`, which takes the element to render into
// and hands back the root, which React Native's types alone describe.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const runApplication = AppRegistry.runApplication.bind(
  AppRegistry,
) as unknown as (
  appKey: string,
  parameters: { readonly initialProps: object; readonly rootTag: HTMLElement },
) => Mounted['root']

afterEach(() => {
  for (const { container, root } of drawn.splice(0)) {
    root?.unmount()
    container.remove()
  }
  vi.restoreAllMocks()
})

function boxOf(id: string) {
  return elementOf(id).getBoundingClientRect()
}

// A headline that changes its words with no render of the bar.
function Counting() {
  const [count, setCount] = useState(1)
  useEffect(() => {
    const add = () => {
      setCount((now) => now + 1)
    }
    window.addEventListener('app-bar-count', add)
    return () => {
      window.removeEventListener('app-bar-count', add)
    }
  }, [])

  return <Text>A headline that holds {count}</Text>
}

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

function Figure() {
  return <Text>$1,245.32</Text>
}

// The links that take the focus, by their words.
function focusable() {
  const links = document.querySelectorAll('[role="link"]')
  return [...links].flatMap((link) => {
    if (!(link instanceof HTMLElement)) {
      return []
    }
    // A link made `inert` while it has the focus keeps it until the next frame.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    link.focus()
    return document.activeElement === link ? [link.textContent] : []
  })
}

async function frames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await frames(count - 1)
}

// The foot of the bar as it is drawn, less the scroll view's top edge.
function measure() {
  const screen = boxOf('screen').top
  return {
    content: boxOf('content').top - screen,
    foot: boxOf('app-bar-paper').bottom - screen,
    view: boxOf('scroller').height,
  }
}

async function mounted(name: string, props: ScreenProps) {
  await mountedAs(name, <Screen {...props} />)
}

async function mountedAs(name: string, element: ReactNode) {
  const container = document.createElement('div')
  container.id = name
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => (
    <ThemeScope scheme="light">
      <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>
    </ThemeScope>
  ))
  const root = runApplication(name, { initialProps: {}, rootTag: container })
  drawn.push({ container, root })
  await document.fonts.ready
  await frames(10)
}

function Screen({ bar: own, content, inset = true }: ScreenProps) {
  const { bar, contentInset, scrollView } = useAppBarCollapse()

  return (
    <View style={SCREEN} testID="screen">
      <AppBar
        headline="Headline"
        size="lg"
        subtitle="Supporting line"
        {...own}
        {...bar}
      />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={paddingFor(inset ? contentInset : NONE)}
        style={FILL}
        testID="scroller"
      >
        <View style={tall(content)} testID="content">
          <Text>Supporting line</Text>
        </View>
      </Animated.ScrollView>
    </View>
  )
}

// A headline that draws words of its own.
function Whole() {
  return <Text>A headline that holds $1,245.32</Text>
}

const NONE = { bottom: 0, top: 0 }

function paddingFor({ bottom, top }: { bottom: number; top: number }) {
  return { paddingBottom: bottom, paddingTop: top }
}

// What a press meets `y` below the screen's top, a little in from its start,
// where the bar's words are.
function pressedAt(y: number) {
  const { left, top } = boxOf('screen')
  const found = document.elementFromPoint(left + 40, top + y)
  if (found === null) {
    throw new TypeError('expected something to press')
  }
  return found
}

// Scrolls, and waits for the event that says so before the frames that draw it:
// under load Chromium can run several frames' callbacks before it sends one,
// and the bar hears of the scroll from nothing else.
async function scrollTo(offset: number) {
  const scroller = elementOf('scroller')
  const before = scroller.scrollTop
  const heard = new Promise((resolve) => {
    scroller.addEventListener('scroll', resolve, { once: true })
  })
  scroller.scrollTop = offset
  if (scroller.scrollTop !== before) {
    await heard
  }
  await frames(4)
}

function tall(height: number) {
  return { height }
}


const ROUNDS = 150
describe('stuck', () => {
  it('repeats', { timeout: 840000 }, async () => {
    const bad: unknown[] = []
    const settledAt: Record<string, number> = {}
    for (let round = 0; round < ROUNDS; round += 1) {
      const name = `stuck-${round}`
      const events: unknown[] = []
      const t0 = performance.now()
      const hear = (event: Event) => {
        const target = event.target as HTMLElement
        events.push([Math.round(performance.now() - t0), 'scroll', target.scrollTop, target.scrollHeight])
      }
      window.addEventListener('scroll', hear, true)
      await mounted(name, { content: SCREEN.height - EXPANDED + 10 })
      const scroller = elementOf('scroller')
      const writes = new MutationObserver(() => {
        events.push([Math.round(performance.now() - t0), 'paper', elementOf('app-bar-paper').style.transform])
      })
      writes.observe(elementOf('app-bar-paper'), { attributes: true })
      const before = { height: scroller.scrollHeight, ...measure() }
      events.push([Math.round(performance.now() - t0), 'set'])
      await scrollTo(1000)
      const feet: number[] = [Math.round(measure().foot)]
      for (let frame = 0; frame < 30; frame += 1) {
        await frames(1)
        feet.push(Math.round(measure().foot))
      }
      const first = feet.findIndex((foot) => foot === TOP_BAR)
      settledAt[first] = (settledAt[first] ?? 0) + 1
      if (first === -1 || first > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        const late = measure()
        const top = scroller.scrollTop
        scroller.scrollTop = 50
        await frames(6)
        bad.push({ before, events, feet: feet.join(), first, late, moved: measure(), round, top })
      }
      window.removeEventListener('scroll', hear, true)
      writes.disconnect()
      for (const { container, root } of drawn.splice(0)) {
        root?.unmount()
        container.remove()
      }
    }
    console.log('STUCK ' + JSON.stringify({ bad: bad.length, settledAt }))
    for (const one of bad.slice(0, 6)) console.log('STUCK-ONE ' + JSON.stringify(one))
    expect(bad.length).toBe(0)
  })
})
