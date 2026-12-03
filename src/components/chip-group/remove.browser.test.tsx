/// <reference lib="dom" />
import type { RootTag } from 'react-native'

import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ChipGroup } from '.'

// Where a close target's reach ends, which only layout says: in a group that
// selects, a press at the end of a removable chip's label selects the chip,
// and in one that selects nothing, the target reaches over it. Jest lays
// nothing out, so this is a hit test in Chromium through
// `npm run test:storybook`, where React Native Web draws the group and the
// browser finds what lies under a point.

const SELECTED =
  '[aria-checked="true"], [aria-pressed="true"], [aria-selected="true"]'

const containers: HTMLElement[] = []

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The end of a label's text, 1px in, halfway down it.
function labelEnd(container: HTMLElement, text: string) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.textContent === text) {
      const range = document.createRange()
      range.selectNodeContents(node)
      const { bottom, right, top } = range.getBoundingClientRect()

      return { x: right - 1, y: (top + bottom) / 2 }
    }
  }
  throw new Error(`expected a label reading ${text}`)
}

async function mounted(
  name: string,
  selectionMode: 'multiple' | 'none',
  onRemove: () => void,
) {
  function Harness() {
    return (
      <ChipGroup
        label="Label"
        onRemove={onRemove}
        selectionMode={selectionMode}
      >
        <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
        <ChipGroup.Chip id="second">Second item</ChipGroup.Chip>
      </ChipGroup>
    )
  }

  const container = document.createElement('div')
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

// A click where a finger would land, on whatever lies under the point, as
// the browser's own hit test finds it.
async function pressAt({ x, y }: { x: number; y: number }) {
  const hit = document.elementFromPoint(x, y)
  expect(hit).not.toBeNull()
  hit?.dispatchEvent(
    new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }),
  )
  await settled()
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts the labels are set in load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

describe("a removable chip's label end", () => {
  it('selects the chip in a group that selects', async () => {
    const onRemove = vi.fn()
    const container = await mounted('remove-selecting', 'multiple', onRemove)

    expect(container.querySelector(SELECTED)).toBeNull()
    await pressAt(labelEnd(container, 'Second item'))

    expect(onRemove).not.toHaveBeenCalled()
    expect(container.querySelector(SELECTED)?.textContent).toContain(
      'Second item',
    )
  })

  // The same point, in a group where a press on the chip does nothing, lies
  // in the close target's 48dp: what the case above proves is not reached.
  it('removes the chip in a group that selects nothing', async () => {
    const onRemove = vi.fn()
    const container = await mounted('remove-only', 'none', onRemove)

    await pressAt(labelEnd(container, 'Second item'))

    expect(onRemove).toHaveBeenCalledWith(new Set(['second']))
  })
})
