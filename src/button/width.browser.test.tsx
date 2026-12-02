/// <reference lib="dom" />
import type { RootTag } from 'react-native'

import { composeStories } from '@storybook/react'
import { useEffect, useState } from 'react'
import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import * as stories from '../components/button-group/index.stories'

// A selectable button holds its label at the bold width, so selecting it
// moves nothing beside it. Jest lays nothing out, so this is pinned here, in
// Chromium through `npm run test:storybook`, where React Native Web draws the
// group and the browser measures it: a connected group's buttons keep their
// place and their width as the first is selected.
const { Connected } = composeStories(stories)

const NONE: readonly string[] = []
const FIRST = ['first']

// What the test hands the group it renders, once the group has mounted.
const control: { select?: (keys: readonly string[]) => void } = {}

function Harness() {
  const [keys, setKeys] = useState(NONE)

  useEffect(() => {
    control.select = setKeys
  }, [])

  return <Connected selectedKeys={keys} />
}

AppRegistry.registerComponent('width', () => Harness)

const containers: HTMLElement[] = []

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// Each button's left edge and width, in the group's order.
function boxes(container: HTMLElement) {
  return [...container.querySelectorAll('[role="radio"]')].map((button) => {
    const { width, x } = button.getBoundingClientRect()

    return { width, x }
  })
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts the labels are set in load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

describe('a connected group', () => {
  it('keeps every button where it was, and as wide, as one is selected', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    containers.push(container)

    AppRegistry.runApplication('width', {
      initialProps: {},
      // React Native Web takes the element to render into where React Native
      // takes a native root's tag, which its types alone describe.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
      rootTag: container as unknown as RootTag,
    })
    await settled()
    const before = boxes(container)

    control.select?.(FIRST)
    await settled()
    const after = boxes(container)

    // Three buttons, each drawn, and the first now selected, so the
    // comparison below is of a selection that happened rather than of two
    // empty lists.
    expect(before).toHaveLength(3)
    expect(before.every(({ width }) => width > 0)).toBe(true)
    expect(
      container.querySelector('[role="radio"][aria-checked="true"]'),
    ).not.toBeNull()
    expect(after).toEqual(before)
  })
})
