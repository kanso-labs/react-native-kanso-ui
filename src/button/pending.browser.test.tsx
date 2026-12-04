/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { Button } from '../components/button'
import { IconButton } from '../components/icon-button'
import { SearchGlyph } from '../glyphs'

// A pending button draws Kanso's 24dp spinner in every size, which has to sit
// inside the button, the 32dp `xs` included, with room above and below. Jest
// lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`, where React Native Web draws the button and the
// browser measures it.

const containers: HTMLElement[] = []

const SIZES = ['xs', 'md', 'lg'] as const

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The ring's box and the button's, from the button with `testID`.
function boxesOf(container: HTMLElement) {
  const button = container.querySelector('[data-testid="button"]')
  const ring = button?.querySelector('[role="progressbar"]')
  if (!(button instanceof HTMLElement) || !(ring instanceof Element)) {
    throw new TypeError('expected a pending button and its ring')
  }

  return {
    box: button.getBoundingClientRect(),
    ring: ring.getBoundingClientRect(),
  }
}

async function mounted(name: string, element: ReactElement) {
  const container = document.createElement('div')
  container.style.width = '360px'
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
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))

  return container
}

describe('the pending ring', () => {
  it.each(SIZES)('is 24dp and inside a Button at %s', async (size) => {
    const container = await mounted(
      `pending-button-${size}`,
      <Button isPending size={size} testID="button">
        Label
      </Button>,
    )
    const { box, ring } = boxesOf(container)

    expect([ring.width, ring.height]).toEqual([24, 24])
    expect(ring.top).toBeGreaterThanOrEqual(box.top)
    expect(ring.bottom).toBeLessThanOrEqual(box.bottom)
    // Centred, so `xs` keeps 4dp above and below.
    expect(ring.top - box.top).toBeCloseTo(box.bottom - ring.bottom, 0)
  })

  it.each(SIZES)('is 24dp and inside an IconButton at %s', async (size) => {
    const container = await mounted(
      `pending-icon-button-${size}`,
      <IconButton aria-label="Label" isPending size={size} testID="button">
        <SearchGlyph />
      </IconButton>,
    )
    const { box, ring } = boxesOf(container)

    expect([ring.width, ring.height]).toEqual([24, 24])
    expect(ring.top).toBeGreaterThanOrEqual(box.top)
    expect(ring.bottom).toBeLessThanOrEqual(box.bottom)
  })
})
