/// <reference lib="dom" />
import type { RootTag } from 'react-native'

import { composeStories } from '@storybook/react'
import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import * as stories from './index.stories'

// `delay` on real timers, in Chromium through `npm run test:storybook`, where
// React Native Web draws the `Delayed` story: Jest's suite runs the same wait
// on fake timers, and this is the one check that the browser's own clock
// keeps the skeleton out of the page, and out of the accessibility tree, for
// the second it waits. It also reads what the web build hands a screen
// reader once the skeleton draws: one busy progress bar, named Loading, whose
// shapes are hidden.
const { Delayed } = composeStories(stories)

AppRegistry.registerComponent('delayed-skeleton', () => Delayed)

const containers: HTMLElement[] = []

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

async function frames() {
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

async function sleep(milliseconds: number) {
  await new Promise((resolve) => setTimeout(resolve, milliseconds))
}

describe('a delayed skeleton', () => {
  it('draws nothing for its second, then one busy progress bar named Loading', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    containers.push(container)

    // When the progress bar first appears, noted as the page changes rather
    // than when a poll next looks.
    let drawnAt: number | undefined
    const observer = new MutationObserver(() => {
      if (
        drawnAt === undefined &&
        container.querySelector('[role="progressbar"]') !== null
      ) {
        drawnAt = performance.now()
      }
    })
    observer.observe(container, { childList: true, subtree: true })

    const mounted = performance.now()
    AppRegistry.runApplication('delayed-skeleton', {
      initialProps: {},
      // React Native Web takes the element to render into where React Native
      // takes a native root's tag, which its types alone describe.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
      rootTag: container as unknown as RootTag,
    })
    await frames()

    // The heading the screen already knows is there from the start, as text
    // outside the skeleton.
    expect(container.querySelector('[role="heading"]')?.textContent).toBe(
      'Headline',
    )
    expect(container.querySelector('[role="progressbar"]')).toBeNull()

    await sleep(800 - (performance.now() - mounted))
    expect(container.querySelector('[role="progressbar"]')).toBeNull()

    await sleep(1000 - (performance.now() - mounted))
    await expect
      .poll(() => container.querySelectorAll('[role="progressbar"]').length)
      .toBe(1)

    observer.disconnect()
    const bar = container.querySelector('[role="progressbar"]')

    // The skeleton mounts after `mounted` is read, so its second ends no
    // sooner than a second after it; a browser timer may fire a few
    // milliseconds early, which the margin leaves room for.
    expect(drawnAt).toBeDefined()
    expect((drawnAt ?? 0) - mounted).toBeGreaterThanOrEqual(1000 - 20)
    expect(bar?.getAttribute('aria-busy')).toBe('true')
    expect(bar?.getAttribute('aria-label')).toBe('Loading')
    expect(bar?.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    expect(bar?.querySelector('[role="heading"]')).toBeNull()
  })
})
