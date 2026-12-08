/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { Meter } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// A segmented meter's layout, which needs it: the segments filling from the
// start edge either way round, the library's late caption under the bar, and
// a long label and its figures in half a phone's row at a large text size,
// the label breaking inside itself and the figures whole at the row's end.
// Jest lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`. src/components/status-layout.browser.test.tsx
// pins the track, the segments' widths and the marker.

const containers: HTMLElement[] = []

// Half a phone's row, as a summary of a few counts gives each meter.
const HALF = 160

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function elementOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = 360) {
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

// The segments, in the order they are drawn, by the track that holds them:
// the element under `root` whose children are as many and all 4dp tall.
function segmentsOf(root: HTMLElement, count: number) {
  const track = [...root.querySelectorAll('div')].find(
    (node) =>
      node.children.length === count &&
      [...node.children].every(
        (child) => child.getBoundingClientRect().height === 4,
      ),
  )
  if (track === undefined) {
    throw new Error(`expected a track of ${String(count)} segments`)
  }
  return [...track.children].map((segment) => ({
    box: segment.getBoundingClientRect(),
    fill: getComputedStyle(segment).backgroundColor,
  }))
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

function textOf(container: HTMLElement, text: string) {
  const found = [...container.querySelectorAll('div, span')].find(
    (node) => node.textContent === text && node.children.length === 0,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${text}`)
  }
  return found
}

describe("a segmented meter's layout", () => {
  it('fills its segments from the start edge, on the left', async () => {
    const container = await mounted(
      'meter-ltr',
      <Meter
        label="Label"
        maxValue={4}
        segments={4}
        testID="meter"
        value={1}
      />,
    )
    const [first, ...rest] = segmentsOf(elementOf(container, 'meter'), 4)

    expect(rest.every(({ box }) => box.left > first.box.left)).toBe(true)
    expect(rest.every(({ fill }) => fill !== first.fill)).toBe(true)
  })

  it('fills its segments from the start edge, on the right, right to left', async () => {
    const container = await mounted(
      'meter-rtl',
      <View {...RIGHT_TO_LEFT}>
        <I18nProvider locale="ar-AE">
          <Meter
            label="Label"
            maxValue={4}
            segments={4}
            testID="meter"
            value={1}
          />
        </I18nProvider>
      </View>,
    )
    const [first, ...rest] = segmentsOf(elementOf(container, 'meter'), 4)

    expect(rest.every(({ box }) => box.right < first.box.right)).toBe(true)
    expect(rest.every(({ fill }) => fill !== first.fill)).toBe(true)
  })

  it('writes its own late caption under the bar', async () => {
    const container = await mounted(
      'meter-late',
      <Meter
        label="Label"
        late={1}
        maxValue={4}
        segments={4}
        testID="meter"
        value={2}
      />,
    )
    const [segment] = segmentsOf(elementOf(container, 'meter'), 4)
    const caption = textOf(container, '1 late').getBoundingClientRect()

    expect(caption.top).toBeGreaterThanOrEqual(segment.box.bottom)
  })

  it.each([
    ['the default text size', {}],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    'breaks a long label and keeps the figures whole in half a row, at %s',
    async (name, theme) => {
      const container = await mounted(
        `meter-long-${name}`,
        <ThemeScope theme={theme}>
          <I18nProvider locale="de-DE">
            <Meter
              label="Unterstützungszeilenüberschrift"
              late={1}
              maxValue={4}
              segments={4}
              testID="meter"
              value={2}
            />
          </I18nProvider>
        </ThemeScope>,
        HALF,
      )
      const meter = elementOf(container, 'meter').getBoundingClientRect()
      const label = textOf(container, 'Unterstützungszeilenüberschrift')
      const figures = textOf(container, '2/4')
      const caption = textOf(container, '1 verspätet')

      expect(meter.width).toBeLessThanOrEqual(HALF)
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
      expect(figures.scrollWidth).toBeLessThanOrEqual(figures.clientWidth)
      expect(figures.getBoundingClientRect().right).toBeLessThanOrEqual(
        meter.right,
      )
      expect(caption.scrollWidth).toBeLessThanOrEqual(caption.clientWidth)
    },
  )
})
