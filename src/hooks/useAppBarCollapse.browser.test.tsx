/// <reference lib="dom" />
import { AppRegistry, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppBar } from '../components/app-bar'
import { ThemeScope } from '../theme-scope'
import { useAppBarCollapse } from './useAppBarCollapse'

// What an app bar that collapses with the scroll does to its screen, which
// needs layout, so it is measured in Chromium through `npm run test:storybook`:
// the content stays right under the bar's foot at every offset, the scroll
// view never changes size, and a screen that only just overflows can still
// collapse the bar whole. A device's own scroll is read on a device.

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
  /** How tall the content is, without the bar's room. */
  readonly content: number
  /** Whether the screen leaves the bar's room. */
  readonly inset?: boolean
}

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

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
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
  const container = document.createElement('div')
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => (
    <ThemeScope scheme="light">
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen {...props} />
      </SafeAreaProvider>
    </ThemeScope>
  ))
  const root = runApplication(name, { initialProps: {}, rootTag: container })
  drawn.push({ container, root })
  await document.fonts.ready
  await frames(10)
}

function Screen({ content, inset = true }: ScreenProps) {
  const { bar, contentInset, scrollView } = useAppBarCollapse()

  return (
    <View style={SCREEN} testID="screen">
      <AppBar
        {...bar}
        headline="Headline"
        size="lg"
        subtitle="Supporting line"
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

const NONE = { bottom: 0, top: 0 }

function paddingFor({ bottom, top }: { bottom: number; top: number }) {
  return { paddingBottom: bottom, paddingTop: top }
}

async function scrollTo(offset: number) {
  elementOf('scroller').scrollTop = offset
  await frames(4)
}

function tall(height: number) {
  return { height }
}

describe('a bar that collapses with the scroll', () => {
  it('keeps the content right under its foot, and the scroll view its size', async () => {
    await mounted('app-bar-long', { content: 2000 })
    const view = SCREEN.height - TOP_BAR

    expect(measure()).toEqual({ content: EXPANDED, foot: EXPANDED, view })

    for (const offset of [1, 20, 53, 90, EXPANDED - TOP_BAR]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each scroll follows the last
      await scrollTo(offset)

      expect(measure()).toEqual({
        content: EXPANDED - offset,
        foot: EXPANDED - offset,
        view,
      })
    }

    await scrollTo(700)
    expect(measure()).toEqual({ content: EXPANDED - 700, foot: TOP_BAR, view })
  })

  it('does not scroll a screen whose content fits under it', async () => {
    await mounted('app-bar-fits', { content: SCREEN.height - EXPANDED })

    const scroller = elementOf('scroller')
    expect(scroller.scrollHeight).toBe(scroller.clientHeight)
  })

  it('collapses whole over content that only just overflows', async () => {
    await mounted('app-bar-short', { content: SCREEN.height - EXPANDED + 10 })

    await scrollTo(1000)

    expect(elementOf('scroller').scrollTop).toBe(EXPANDED - TOP_BAR)
    expect(measure()).toMatchObject({ content: TOP_BAR, foot: TOP_BAR })
  })

  it('says so once when a screen leaves it no room', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue()
    await mounted('app-bar-room', { content: 2000 })
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining('contentInset'),
    )

    await mounted('app-bar-no-room', { content: 2000, inset: false })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('contentInset'))
  })
})
