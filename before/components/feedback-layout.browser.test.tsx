/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { HostInstance } from 'react-native'

import { createRef } from 'react'
import { AppRegistry } from 'react-native'
import Animated from 'react-native-reanimated'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import { PlusGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { Snackbar } from './snackbar'
import { Tooltip } from './tooltip'

// Snackbar's, Tooltip's and EmptyState's measurements, which need layout:
// the strip's 48dp height and 560dp cap, its 36dp controls inside it, the
// tooltip's 240dp cap and its 4dp gap below the control, and the empty
// state's 320dp line and 48dp button. Jest lays nothing out, so this is
// pinned here, in Chromium through `npm run test:storybook`, as
// src/components/overlays-layout.browser.test.tsx pins Dialog and Sheet. The
// run asks for reduced motion, so a surface is measured where it rests.

type MountedApp = {
  readonly container: HTMLElement
  readonly root: undefined | { readonly unmount: () => void }
}

const mountedApps: MountedApp[] = []

// React Native Web's `runApplication`, which takes the element to render into
// and hands back the root, which React Native's types alone describe.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const runApplication = AppRegistry.runApplication.bind(
  AppRegistry,
) as unknown as (
  appKey: string,
  parameters: { readonly initialProps: object; readonly rootTag: HTMLElement },
) => MountedApp['root']

const ACTION = { label: 'Undo', onPress: () => {} }
const ADD = { label: 'Label', onPress: () => {} }
const RETRY = { label: 'Try again', onPress: () => {} }
const LONG =
  'Supporting line long enough to run past the width the surface allows, so it wraps onto further lines.'
const PLUS = <PlusGlyph />

afterEach(async () => {
  for (const { container, root } of mountedApps.splice(0)) {
    root?.unmount()
    container.remove()
  }
  await page.viewport(414, 896)
})

function boxOf(id: string) {
  return elementOf(id).getBoundingClientRect()
}

function buttonNamed(name: string) {
  const found = [...document.querySelectorAll('[role="button"], button')].find(
    (node) =>
      node.getAttribute('aria-label') === name ||
      node.textContent.trim() === name,
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected a button named ${name}`)
  }
  return found.getBoundingClientRect()
}

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

// Waits `count` animation frames, one after another.
async function frames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await frames(count - 1)
}

async function mounted(name: string, element: ReactElement) {
  const container = document.createElement('div')
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => element)
  const root = runApplication(name, {
    initialProps: {},
    rootTag: container,
  })
  mountedApps.push({ container, root })
  await settled()
}

async function settled() {
  await document.fonts.ready
  await frames(6)
  await new Promise((resolve) => setTimeout(resolve, 400))
}

// The first element drawing `text` itself.
function textBox(text: string) {
  const found = [...document.querySelectorAll('div, span')].find(
    (node) => node.childElementCount === 0 && node.textContent.startsWith(text),
  )
  if (found === undefined) {
    throw new Error(`expected ${text}`)
  }
  return found.getBoundingClientRect()
}

describe('Snackbar', () => {
  // A leaving strip is made `inert` through its ref, which Reanimated hands
  // the caller as the wrapped view's own: under React Native Web, the DOM
  // node. Jest has no DOM, so its test stands an `HTMLElement` in; this pins
  // the node itself. The strip's fade cannot be caught here, since the run
  // asks for reduced motion and a strip then leaves at once.
  it('reaches the DOM node through a ref on Reanimated’s view', async () => {
    const ref = createRef<HostInstance>()
    await mounted(
      'feedback-animated-ref',
      <Animated.View ref={ref} testID="animated" />,
    )

    expect(ref.current).toBeInstanceOf(HTMLElement)
    expect(ref.current).toBe(elementOf('animated'))
  })

  it('is a 48dp strip with its 36dp controls inside it', async () => {
    const queue = new Snackbar.Queue()
    queue.add('Label', { action: ACTION, showCloseButton: true })
    await mounted(
      'snackbar-strip',
      <ThemeScope>
        <Snackbar queue={queue} testID="region" />
      </ThemeScope>,
    )

    const strip = elementOf('region').firstElementChild?.getBoundingClientRect()
    const undo = buttonNamed('Undo')
    const close = buttonNamed('Close')

    expect(strip?.height).toBe(48)
    expect(undo.height).toBe(36)
    expect([close.width, close.height]).toEqual([36, 36])
    // The 6dp above and below each control is the target's reach, inside
    // the strip rather than past it.
    expect(undo.top - (strip?.top ?? 0)).toBe(6)
    expect((strip?.bottom ?? 0) - close.bottom).toBe(6)
    expect((strip?.right ?? 0) - close.right).toBe(6)
  })

  it('spans the window less 8dp margins on a phone', async () => {
    await page.viewport(414, 896)
    const queue = new Snackbar.Queue()
    queue.add('Label')
    await mounted(
      'snackbar-phone',
      <ThemeScope>
        <Snackbar queue={queue} testID="region" />
      </ThemeScope>,
    )

    const strip = elementOf('region').firstElementChild?.getBoundingClientRect()

    expect(strip?.width).toBe(414 - 16)
  })

  it('takes at most 560dp from 600dp up', async () => {
    await page.viewport(1024, 768)
    const queue = new Snackbar.Queue()
    queue.add(LONG)
    await mounted(
      'snackbar-wide',
      <ThemeScope>
        <Snackbar queue={queue} testID="region" />
      </ThemeScope>,
    )

    const strip = elementOf('region').firstElementChild?.getBoundingClientRect()

    expect(strip?.width).toBe(560)
  })
})

describe('Tooltip', () => {
  it('opens 4dp below the control it names, at most 240dp wide', async () => {
    await mounted(
      'tooltip-below',
      <ThemeScope>
        <Tooltip defaultOpen label={LONG} testID="tooltip">
          <IconButton aria-label="Add" testID="trigger">
            {PLUS}
          </IconButton>
        </Tooltip>
      </ThemeScope>,
    )

    const trigger = boxOf('trigger')
    const tooltip = boxOf('tooltip')

    expect(tooltip.top - trigger.bottom).toBeCloseTo(4, 0)
    expect(tooltip.width).toBeLessThanOrEqual(240)
    expect(tooltip.width).toBeGreaterThan(200)
  })
})

describe('EmptyState', () => {
  it('holds its line to 320dp and draws its button at 48dp', async () => {
    await mounted(
      'empty-state',
      <ThemeScope>
        <EmptyState
          action={ADD}
          description={LONG}
          testID="state"
          title="Headline"
        />
      </ThemeScope>,
    )

    expect(textBox('Supporting line').width).toBeLessThanOrEqual(320)
    expect(buttonNamed('Label').height).toBe(48)
    expect(boxOf('state').width).toBeGreaterThan(320)
  })

  it('draws the button for a status at 48dp', async () => {
    await mounted(
      'empty-state-status',
      <ThemeScope>
        <EmptyState
          action={RETRY}
          description="Supporting line"
          kind="status"
          title="Headline"
        />
      </ThemeScope>,
    )

    expect(buttonNamed('Try again').height).toBe(48)
  })
})
