/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { useEffect, useState } from 'react'
import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { Chip } from './chip'
import { ChipGroup } from './chip-group'
import { SegmentedControl } from './segmented-control'

// A selection moves nothing: a chip keeps the check's room while it draws no
// check, and a segment's label holds its width at the chosen weight. Jest
// lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`, where React Native Web draws the controls and the
// browser measures them, as src/button/width.browser.test.tsx pins a
// selectable button.

const NONE: readonly string[] = []
// A row the chips sit in at their own widths: the root's column would
// stretch each across the page, where its width could never change.
const ROW = { alignItems: 'flex-start', flexDirection: 'row', gap: 8 } as const
const FIRST = ['first']
const SECOND = ['second']

// What the test hands the control it renders, once it has mounted.
const control: { select?: (keys: readonly string[]) => void } = {}

const containers: HTMLElement[] = []

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// Each element's left edge and width, in the order the selector finds them.
function boxes(container: HTMLElement, selector: string) {
  return [...container.querySelectorAll(selector)].map((each) => {
    const { width, x } = each.getBoundingClientRect()

    return { width, x }
  })
}

// Renders `draw` with the keys the test selects, into a container of its own.
async function mounted(
  name: string,
  draw: (keys: readonly string[]) => ReactElement,
) {
  function Harness() {
    const [keys, setKeys] = useState(NONE)

    useEffect(() => {
      control.select = setKeys
    }, [])

    return draw(keys)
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

async function selectThenMeasure(container: HTMLElement, selector: string) {
  const before = boxes(container, selector)
  control.select?.(SECOND)
  await settled()

  return { after: boxes(container, selector), before }
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts the labels are set in load,
// and the eases a selection runs.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => setTimeout(resolve, 400))
}

describe('a selection', () => {
  it('keeps a filter chip as wide selected as not', async () => {
    const container = await mounted('chip', (keys) => (
      <View style={ROW}>
        <Chip isSelected={keys.includes('first')}>First item</Chip>
        <Chip isSelected={keys.includes('second')}>Second item</Chip>
      </View>
    ))
    const { after, before } = await selectThenMeasure(
      container,
      '[role="button"]',
    )

    // Two chips, each drawn, and the second now selected, so the comparison
    // below is of a selection that happened rather than of two empty lists.
    expect(before).toHaveLength(2)
    expect(before.every(({ width }) => width > 0)).toBe(true)
    expect(
      container.querySelector('[role="button"][aria-pressed="true"]'),
    ).not.toBeNull()
    expect(after).toEqual(before)
  })

  it.each([
    ['selectable', undefined],
    ['selectable and removable', () => {}],
  ])(
    'keeps a %s chip in a group as wide selected as not',
    async (_case, onRemove) => {
      const container = await mounted(`group-${_case}`, (keys) => (
        <ChipGroup
          label="Label"
          onRemove={onRemove}
          selectedKeys={keys}
          selectionMode="multiple"
        >
          <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
          <ChipGroup.Chip id="second">Second item</ChipGroup.Chip>
        </ChipGroup>
      ))
      const chips = '[aria-pressed], [aria-checked], [aria-selected]'
      const { after, before } = await selectThenMeasure(container, chips)

      // Two chips, each drawn, and the second now selected, so the
      // comparison below is of a selection that happened rather than of the
      // unselected layout twice.
      expect(before).toHaveLength(2)
      expect(before.every(({ width }) => width > 0)).toBe(true)
      expect(
        container.querySelector(
          '[aria-checked="true"], [aria-pressed="true"], [aria-selected="true"]',
        )?.textContent,
      ).toContain('Second item')
      expect(after).toEqual(before)
    },
  )

  it('keeps every segment where it was, and as wide, as another is chosen', async () => {
    const container = await mounted('segments', (keys) => (
      <SegmentedControl
        aria-label="Label"
        selectedKeys={keys.length === 0 ? FIRST : keys}
      >
        <SegmentedControl.Segment id="first">
          First item
        </SegmentedControl.Segment>
        <SegmentedControl.Segment id="second">
          Second item
        </SegmentedControl.Segment>
        <SegmentedControl.Segment id="third">
          Third item
        </SegmentedControl.Segment>
      </SegmentedControl>
    ))
    const { after, before } = await selectThenMeasure(
      container,
      '[role="radio"]',
    )

    expect(before).toHaveLength(3)
    expect(before.every(({ width }) => width > 0)).toBe(true)
    expect(
      container
        .querySelector('[role="radio"][aria-checked="true"]')
        ?.textContent.startsWith('Second item'),
    ).toBe(true)
    expect(after).toEqual(before)
  })
})
