/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PopoverSide } from '.'

import { Popover } from '.'
import { ThemeScope } from '../../theme-scope'
import { Button } from '../button'

// A popover's arrow as React Native Web draws it in Chromium, which Jest
// cannot lay out: the point reaching 9dp past the panel's edge on each side,
// with the gap `sideOffset` sets running from the trigger to the point, its
// centre on the trigger's middle, and nothing of it drawn over the panel. Run
// through `npm run test:storybook`.

const containers: HTMLElement[] = []

const SIDES: readonly PopoverSide[] = ['top', 'right', 'bottom', 'left']

// Longer than the panel's entry, the short3 duration.
const MOTION_SETTLED = 600

// Leaves the panel room on the side it asks for, whatever the width of the
// browser's window: the trigger in the middle for `top` and `bottom`, at
// the start for `right` and at the end for `left`.
const FRAMES = {
  bottom: { alignItems: 'center', paddingVertical: 200 },
  left: { alignItems: 'flex-end', paddingHorizontal: 16, paddingVertical: 200 },
  right: {
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 200,
  },
  top: { alignItems: 'center', paddingVertical: 200 },
} as const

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

// Renders `element` into a container of its own.
async function mounted(name: string, element: ReactElement) {
  const container = document.createElement('div')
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

// Waits `count` animation frames, one after another.
async function nextFrames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await nextFrames(count - 1)
}

// Frames for React Native Web to apply the styles a render set, for the
// panel to be measured and placed, and for the browser to lay it out.
async function settled() {
  await document.fonts.ready
  await nextFrames(6)
}

describe("a popover's arrow, laid out", () => {
  it.each(SIDES)(
    'reaches 9dp past the panel toward the trigger’s middle on `%s`, the gap running to its point',
    async (side) => {
      const container = await mounted(
        `arrow-${side}`,
        <ThemeScope>
          <View style={FRAMES[side]}>
            <Popover defaultOpen>
              <Button testID="trigger" variant="outlined">
                Open
              </Button>
              <Popover.Content arrow side={side} sideOffset={8} testID="panel">
                <Popover.Title>Headline</Popover.Title>
              </Popover.Content>
            </Popover>
          </View>
        </ThemeScope>,
      )
      // The panel is placed once it and its trigger are measured, then fades
      // and scales in; it is measured once it has come to rest.
      await vi.waitFor(() => elementOf(container, 'popover-arrow'), {
        timeout: 5000,
      })
      await new Promise((resolve) => setTimeout(resolve, MOTION_SETTLED))
      const trigger = elementOf(container, 'trigger').getBoundingClientRect()
      const panel = elementOf(container, 'panel').getBoundingClientRect()
      const clip = elementOf(container, 'popover-arrow').getBoundingClientRect()
      const point = elementOf(
        container,
        'popover-arrow-diamond',
      ).getBoundingClientRect()
      const across = side === 'top' || side === 'bottom'
      const middle = across
        ? trigger.left + trigger.width / 2
        : trigger.top + trigger.height / 2
      const centre = across
        ? point.left + point.width / 2
        : point.top + point.height / 2
      // How far the turned square's corner reaches past the panel, and the
      // gap from the trigger to it.
      const reach = {
        bottom: panel.top - point.top,
        left: point.right - panel.right,
        right: panel.left - point.left,
        top: point.bottom - panel.bottom,
      }[side]
      const gap = {
        bottom: point.top - trigger.bottom,
        left: trigger.left - point.right,
        right: point.left - trigger.right,
        top: trigger.top - point.bottom,
      }[side]
      // The clip's side on the panel's edge, which nothing of the arrow
      // passes.
      const inner = {
        bottom: clip.bottom - panel.top,
        left: clip.left - panel.right,
        right: clip.right - panel.left,
        top: clip.top - panel.bottom,
      }[side]

      expect(Math.abs(centre - middle)).toBeLessThanOrEqual(0.5)
      // The turned 14dp square's bounding box is 14√2 ≈ 19.8 wide, and its
      // corner, rounded by 2dp, reaches about 9.
      expect(reach).toBeGreaterThanOrEqual(9)
      expect(reach).toBeLessThanOrEqual(10)
      expect(gap).toBeGreaterThanOrEqual(7)
      expect(gap).toBeLessThanOrEqual(8.5)
      expect(Math.abs(inner)).toBeLessThanOrEqual(0.5)
      expect(
        getComputedStyle(elementOf(container, 'popover-arrow-diamond'))
          .transform,
      ).not.toBe('none')
    },
  )
})
