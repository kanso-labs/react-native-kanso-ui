/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { Tag } from '.'
import { ClockGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// The tag's measurements, which need layout: Kanso's 26dp pill and its 10dp
// sides, which a dashed tag keeps with its border inside them; the 16dp icon,
// tucked 2dp into those sides at the start edge, either way round; and words
// that wrap inside the pill rather than run past a phone's column or be cut
// off, at the default text size and at a large one. Jest lays nothing out, so
// this is pinned here, in Chromium through `npm run test:storybook`, where
// React Native Web draws the tag and the browser measures it.

const containers: HTMLElement[] = []

// A part that would stretch across the column, held at its own width.
const AT_OWN_WIDTH = { alignItems: 'flex-start' } as const

const CLOCK = <ClockGlyph />

// A column narrower than the long words, as a phone's is beside a title.
const NARROW = 240

// Words too long for a narrow column on one line, at either text size.
const LONG = 'Waiting on the second review of the third revision'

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

// The tag's box, its icon's and its words'.
function partsOf(container: HTMLElement) {
  const tag = elementOf(container, 'tag')
  const [icon, words] = [...tag.children]
  if (!(icon instanceof HTMLElement) || !(words instanceof HTMLElement)) {
    throw new TypeError('expected the icon and the words')
  }
  return {
    icon: icon.getBoundingClientRect(),
    tag: tag.getBoundingClientRect(),
    words,
  }
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

describe("the tag's layout", () => {
  it("is Kanso's 26dp pill, the icon 16dp and tucked 2dp into the side", async () => {
    const container = await mounted(
      'tag-pill',
      <View style={AT_OWN_WIDTH}>
        <Tag icon={CLOCK} testID="tag" tone="caution">
          Late
        </Tag>
      </View>,
    )
    const { icon, tag, words } = partsOf(container)
    const text = words.getBoundingClientRect()

    expect(tag.height).toBe(26)
    expect(icon.width).toBe(16)
    expect(icon.height).toBe(16)
    expect(icon.left - tag.left).toBe(8)
    expect(tag.right - text.right).toBe(10)
    expect(text.left - icon.right).toBe(4)
  })

  it('puts the icon at the start edge, on the right, right to left', async () => {
    const container = await mounted(
      'tag-rtl',
      <View {...RIGHT_TO_LEFT} style={AT_OWN_WIDTH}>
        <Tag icon={CLOCK} testID="tag" tone="caution">
          Late
        </Tag>
      </View>,
    )
    const { icon, tag, words } = partsOf(container)
    const text = words.getBoundingClientRect()

    expect(tag.right - icon.right).toBe(8)
    expect(icon.left).toBeGreaterThan(text.right)
    expect(text.left - tag.left).toBe(10)
  })

  it.each([
    ['the default text size', {}],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    'wraps long words inside the pill in a narrow column, at %s',
    async (name, theme) => {
      const container = await mounted(
        `tag-long-${name}`,
        <ThemeScope theme={theme}>
          <View style={AT_OWN_WIDTH}>
            <Tag icon={CLOCK} testID="tag" tone="caution">
              {LONG}
            </Tag>
          </View>
        </ThemeScope>,
        NARROW,
      )
      const { tag, words } = partsOf(container)
      const box = words.getBoundingClientRect()

      expect(tag.width).toBeLessThanOrEqual(NARROW)
      expect(tag.height).toBeGreaterThan(26)
      // 5dp between the words and the fill's top and bottom edges.
      expect(Math.round(box.top - tag.top)).toBe(5)
      expect(Math.round(tag.bottom - box.bottom)).toBe(5)
      expect(words.scrollWidth).toBeLessThanOrEqual(words.clientWidth)
      expect(words.textContent).toBe(LONG)
    },
  )

  // The dashed tag's border comes out of the padding, so it is the filled
  // tag's size with the same words, its icon and words where the filled
  // tag's are.
  it("is a filled tag's size, with its border inside the padding", async () => {
    const container = await mounted(
      'tag-dashed',
      <View style={AT_OWN_WIDTH}>
        <Tag icon={CLOCK} testID="tag" variant="dashed">
          Not joined yet
        </Tag>
        <Tag icon={CLOCK} testID="filled">
          Not joined yet
        </Tag>
      </View>,
    )
    const { icon, tag, words } = partsOf(container)
    const text = words.getBoundingClientRect()
    const filled = elementOf(container, 'filled').getBoundingClientRect()

    expect(getComputedStyle(elementOf(container, 'tag')).borderTopStyle).toBe(
      'dashed',
    )
    expect(tag.height).toBe(26)
    expect(tag.width).toBe(filled.width)
    expect(icon.left - tag.left).toBe(8)
    expect(tag.right - text.right).toBe(10)
  })

  it("puts a dashed tag's icon on the right, right to left", async () => {
    const container = await mounted(
      'tag-dashed-rtl',
      <View {...RIGHT_TO_LEFT} style={AT_OWN_WIDTH}>
        <Tag icon={CLOCK} testID="tag" variant="dashed">
          Not joined yet
        </Tag>
      </View>,
    )
    const { icon, tag, words } = partsOf(container)
    const text = words.getBoundingClientRect()

    expect(tag.right - icon.right).toBe(8)
    expect(icon.left).toBeGreaterThan(text.right)
    expect(text.left - tag.left).toBe(10)
  })

  it.each([
    ['the default text size', {}],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    "wraps a dashed tag's long words inside its outline, at %s",
    async (name, theme) => {
      const container = await mounted(
        `tag-dashed-long-${name}`,
        <ThemeScope theme={theme}>
          <View style={AT_OWN_WIDTH}>
            <Tag icon={CLOCK} testID="tag" variant="dashed">
              {LONG}
            </Tag>
          </View>
        </ThemeScope>,
        NARROW,
      )
      const { tag, words } = partsOf(container)
      const box = words.getBoundingClientRect()

      expect(tag.width).toBeLessThanOrEqual(NARROW)
      expect(tag.height).toBeGreaterThan(26)
      // The 1dp border and 4dp of padding, the filled tag's 5dp.
      expect(Math.round(box.top - tag.top)).toBe(5)
      expect(Math.round(tag.bottom - box.bottom)).toBe(5)
      expect(words.scrollWidth).toBeLessThanOrEqual(words.clientWidth)
      expect(words.textContent).toBe(LONG)
    },
  )
})
