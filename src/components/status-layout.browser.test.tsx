/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { useEffect, useState } from 'react'
import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeScope } from '../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../theming/samples'
import { InlineAlert } from './inline-alert'
import { LoadingIndicator } from './loading-indicator'
import { Meter } from './meter'
import { ProgressIndicator } from './progress-indicator'
import { StatusMark } from './status-mark'

// The status family's measurements, which need layout: the meter's 4dp and
// 8dp tracks, its segments and its target, Kanso's bar filling its row, the
// spinner's two sizes, the inline alert's 48dp target inside its box and its
// focus handoff, and the status mark centred on a label that wraps, its xl
// box whole at every text size and its drawing unturned right to left. Jest lays
// nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`, where React Native Web draws the family and the
// browser measures it, as src/components/content-layout.browser.test.tsx
// pins the content family.

// What the test hands the view it renders, once it has mounted.
const control: { set?: (on: boolean) => void } = {}

const containers: HTMLElement[] = []

const RETRY = { label: 'Try again' }

// A part that would stretch across the column, held at its own width.
const AT_OWN_WIDTH = { alignItems: 'flex-start' } as const

// A column narrow enough for a status label to wrap.
const NARROW = { width: 160 }

// A label long enough to wrap in a narrow column.
const LONG = 'First item · late, past its due time and waiting on review'

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The box of the element with `testID`.
function boxOf(container: HTMLElement, id: string) {
  return elementOf(container, id).getBoundingClientRect()
}

function elementOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Renders `draw` with whether a case's switch is on, into a container of its
// own, at a phone's width.
async function mounted(name: string, draw: (on: boolean) => ReactElement) {
  function Harness() {
    const [on, setOn] = useState(false)

    useEffect(() => {
      control.set = setOn
    }, [])

    return draw(on)
  }

  const container = document.createElement('div')
  container.style.width = '360px'
  document.body.append(container)
  containers.push(container)
  AppRegistry.registerComponent(name, () => Harness)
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

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => setTimeout(resolve, 100))
}

// The track a meter or a bar draws: the widest element under `root` as tall
// as `height`.
function trackOf(root: HTMLElement, height: number) {
  const found = [...root.querySelectorAll('div')]
    .filter((node) => node.getBoundingClientRect().height === height)
    .sort(
      (one, two) =>
        two.getBoundingClientRect().width - one.getBoundingClientRect().width,
    )
    .at(0)
  if (found === undefined) {
    throw new Error(`expected a track ${height} tall`)
  }
  return found
}

describe("the status family's layout", () => {
  it.each([
    ['md', 4],
    ['lg', 8],
  ] as const)(
    'draws a %s meter on a %ddp track across its width',
    async (size, height) => {
      const container = await mounted(`meter-${size}`, () => (
        <Meter label="Label" size={size} testID="meter" value={40} />
      ))
      const meter = elementOf(container, 'meter')
      const track = trackOf(meter, height)
      const [fill] = track.children

      expect(track.getBoundingClientRect().width).toBe(
        meter.getBoundingClientRect().width,
      )
      expect(fill.getBoundingClientRect().width).toBeCloseTo(
        track.getBoundingClientRect().width * 0.4,
        0,
      )
    },
  )

  it('lays segments out the same width, 2dp apart', async () => {
    const container = await mounted('meter-segments', () => (
      <Meter label="Label" maxValue={4} segments={4} testID="meter" value={2} />
    ))
    const boxes = [...trackOf(elementOf(container, 'meter'), 4).children].map(
      (segment) => segment.getBoundingClientRect(),
    )

    const gaps = boxes
      .slice(1)
      .map((box, index) => Math.round(box.left - boxes[index].right))

    expect(boxes).toHaveLength(4)
    expect(boxes.map((box) => Math.round(box.width - boxes[0].width))).toEqual([
      0, 0, 0, 0,
    ])
    expect(gaps).toEqual([2, 2, 2])
  })

  it('centres the target marker on its share of the track', async () => {
    const container = await mounted('meter-target', () => (
      <Meter label="Label" target={50} testID="meter" tone="ink" value={64} />
    ))
    const track = trackOf(elementOf(container, 'meter'), 4)
    const [, marker] = track.children
    const box = track.getBoundingClientRect()

    const drawn = marker.getBoundingClientRect()

    // Centred on the value, half its 2dp either side.
    expect(drawn.left + drawn.width / 2 - box.left).toBeCloseTo(
      box.width / 2,
      0,
    )
    expect(marker.getBoundingClientRect().width).toBe(2)
  })

  it("fills Kanso's 4dp bar across its row", async () => {
    const container = await mounted('progress', () => (
      <ProgressIndicator aria-label="Label" testID="progress" value={40} />
    ))
    const progress = elementOf(container, 'progress')
    const track = trackOf(progress, 4)

    expect(track.getBoundingClientRect().width).toBe(
      progress.getBoundingClientRect().width,
    )
    expect(track.children).toHaveLength(1)
  })

  it.each([
    ['md', 40],
    ['sm', 24],
  ] as const)('draws a %s spinner %ddp square', async (size, side) => {
    const container = await mounted(`spinner-${size}`, () => (
      <View style={AT_OWN_WIDTH}>
        <LoadingIndicator aria-label="Label" size={size} testID="spinner" />
      </View>
    ))
    const box = boxOf(container, 'spinner')

    expect([box.width, box.height]).toEqual([side, side])
  })

  // This measures the room laid out for the 48dp target on iOS and Android.
  // React Native Web applies no hitSlop, so on the web the target is the
  // 32px button, Kanso's web size: 32px on the web, 48 on phones.
  it("lays out room for the inline alert's 48dp target inside the alert", async () => {
    const container = await mounted('alert-target', () => (
      <InlineAlert action={RETRY} testID="alert" title="Late">
        Supporting line.
      </InlineAlert>
    ))
    const alert = boxOf(container, 'alert')
    const button = container.querySelector('[role="button"]')
    if (!(button instanceof HTMLElement) || button.parentElement === null) {
      throw new TypeError('expected the action')
    }
    const target = button.parentElement.getBoundingClientRect()

    expect(button.getBoundingClientRect().height).toBe(32)
    expect(target.height).toBeGreaterThanOrEqual(48)
    expect(target.top).toBeGreaterThanOrEqual(alert.top)
    expect(target.bottom).toBeLessThanOrEqual(alert.bottom)
  })

  it("hands focus to the inline alert's words when its focused action goes", async () => {
    const container = await mounted('alert-focus', (fixed) =>
      fixed ? (
        <InlineAlert live testID="alert" title="Saved" tone="positive">
          The file is up to date.
        </InlineAlert>
      ) : (
        <InlineAlert action={RETRY} live testID="alert" tone="critical">
          Check the connection and try again.
        </InlineAlert>
      ),
    )
    const button = container.querySelector('[role="button"]')
    if (!(button instanceof HTMLElement)) {
      throw new TypeError('expected the action')
    }
    button.focus()

    expect(document.activeElement).toBe(button)

    control.set?.(true)
    await settled()

    const words = document.activeElement
    if (!(words instanceof HTMLElement)) {
      throw new TypeError('expected focus on an element')
    }

    expect(words.textContent).toBe('Saved The file is up to date.')
    expect(words.getAttribute('tabindex')).toBe('-1')

    // It gives the tab index up with focus, so a click on the words
    // otherwise moves focus nowhere.
    words.blur()

    expect(words.hasAttribute('tabindex')).toBe(false)
  })

  it('leaves focus where a reader put it when the action goes without it', async () => {
    const container = await mounted('alert-elsewhere', (fixed) => (
      <>
        <input aria-label="Elsewhere" />
        {fixed ? (
          <InlineAlert title="Saved" tone="positive">
            The file is up to date.
          </InlineAlert>
        ) : (
          <InlineAlert action={RETRY} tone="critical">
            Check the connection and try again.
          </InlineAlert>
        )}
      </>
    ))
    const input = container.querySelector('input')
    input?.focus()
    control.set?.(true)
    await settled()

    expect(document.activeElement).toBe(input)
  })

  it('centres the status mark on a label that wraps', async () => {
    const container = await mounted('mark-wraps', () => (
      <View style={NARROW}>
        <StatusMark state="late" testID="status">
          {LONG}
        </StatusMark>
      </View>
    ))
    const status = elementOf(container, 'status')
    const [mark, label] = [...status.children].map((part) =>
      part.getBoundingClientRect(),
    )

    expect(label.height).toBeGreaterThan(20)
    expect(mark.top + mark.height / 2).toBeCloseTo(
      label.top + label.height / 2,
      0,
    )
    expect(label.left - mark.right).toBeCloseTo(8, 0)
  })

  it('gives the turned diamond room for its corners', async () => {
    const container = await mounted('mark-diamond', () => (
      <View style={AT_OWN_WIDTH}>
        <StatusMark shape="diamond" testID="status" />
      </View>
    ))

    expect(boxOf(container, 'status').width).toBe(10)
  })

  it.each([
    ['false', false],
    ['an empty string', ''],
  ] as const)(
    'draws the mark alone, as wide as itself, for %s',
    async (name, children) => {
      const container = await mounted(`mark-alone-${name}`, () => (
        <View style={AT_OWN_WIDTH}>
          <StatusMark testID="status">{children}</StatusMark>
        </View>
      ))

      expect(boxOf(container, 'status').width).toBe(10)
    },
  )

  // Every xl mark takes the whole 24dp box, so a row of mixed shapes lines
  // up, the turned diamond's corners included.
  it.each(['circle', 'diamond', 'pill', 'square'] as const)(
    'gives an xl %s the whole 24dp box',
    async (shape) => {
      const container = await mounted(`mark-xl-${shape}`, () => (
        <View style={AT_OWN_WIDTH}>
          <StatusMark shape={shape} size="xl" testID="status" />
        </View>
      ))
      const box = boxOf(container, 'status')

      expect(box.width).toBe(24)
      expect(box.height).toBe(24)
    },
  )

  // The mark and its glyph are graphics, so a large text size grows the
  // label and leaves them as they are; the mark stays centred on the label.
  it('keeps an xl mark and its glyph at their size at a large text size', async () => {
    const container = await mounted('mark-xl-large-text', () => (
      <ThemeScope theme={LARGE_TEXT}>
        <View style={NARROW}>
          <StatusMark size="xl" testID="status">
            {LONG}
          </StatusMark>
        </View>
      </ThemeScope>
    ))
    const status = elementOf(container, 'status')
    const [mark, label] = [...status.children].map((part) =>
      part.getBoundingClientRect(),
    )
    const glyph = status.querySelector('svg')?.getBoundingClientRect()

    expect(mark.width).toBe(24)
    expect(mark.height).toBe(24)
    expect(glyph?.width).toBe(16)
    expect(glyph?.height).toBe(16)
    expect(label.height).toBeGreaterThan(48)
    expect(mark.top + mark.height / 2).toBeCloseTo(
      label.top + label.height / 2,
      0,
    )
  })

  // Right to left the label moves to the mark's other side, and the mark
  // keeps its drawing: the stroke still runs from the top right.
  it('puts the label before the mark right to left, and leaves the mark unturned', async () => {
    const container = await mounted('mark-rtl', () => (
      <View {...RIGHT_TO_LEFT}>
        <StatusMark state="missed" testID="status">
          First item · missed
        </StatusMark>
      </View>
    ))
    const status = elementOf(container, 'status')
    const [mark, label] = [...status.children]
    const line = status.querySelector('line')

    expect(mark.getBoundingClientRect().left).toBeGreaterThan(
      label.getBoundingClientRect().right,
    )
    expect(line?.getAttribute('x1')).toBe('10')
    expect(line?.getAttribute('y2')).toBe('10')
    expect(getComputedStyle(mark).transform).toBe('none')
  })
})
