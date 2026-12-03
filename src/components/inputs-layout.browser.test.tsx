/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { useEffect, useState } from 'react'
import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { NumberField } from './number-field'
import { SearchField } from './search-field'
import { TextArea } from './text-area'
import { TextField } from './text-field'

// The inputs family's measurements, which need layout: Kanso's 48dp box under
// its label, the 96dp text area, the 48dp search pill, NumberField's stacked
// steppers' 24dp targets over the box's border, with no browser ring round
// one focused, and a field that moves nothing as its error arrives. Jest lays
// nothing out and draws no browser ring, so this is pinned here, in Chromium
// through `npm run test:storybook`, where React Native Web draws the fields
// and the browser measures them, as
// src/components/selection-width.browser.test.tsx pins the selection family.

// What the test hands the field it renders, once it has mounted.
const control: { invalid?: (invalid: boolean) => void } = {}

const containers: HTMLElement[] = []

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The nearest element around the input that draws a border: the field's box,
// or SearchField's pill, whose border is 0 wide, by its corner instead. By
// the border's width rather than its style, since React Native Web gives
// every view a solid border 0 wide.
function boxAround(input: Element) {
  let node = input.parentElement
  while (node !== null) {
    const style = getComputedStyle(node)
    if (
      Number.parseFloat(style.borderTopWidth) > 0 ||
      Number.parseFloat(style.borderTopLeftRadius) > 0
    ) {
      return node
    }
    node = node.parentElement
  }
  throw new Error('expected a box around the input')
}

function inputIn(container: HTMLElement) {
  const input = container.querySelector('input, textarea')
  if (input === null) {
    throw new Error('expected an input')
  }
  return input
}

// Renders `draw` with whether the field is invalid, into a container of its
// own, at a phone's width.
async function mounted(name: string, draw: (invalid: boolean) => ReactElement) {
  function Harness() {
    const [invalid, setInvalid] = useState(false)

    useEffect(() => {
      control.invalid = setInvalid
    }, [])

    return draw(invalid)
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

describe("the inputs family's layout", () => {
  it('draws a 48dp box 6dp under its label', async () => {
    const container = await mounted('text-field', () => (
      <TextField label="Label" />
    ))
    const box = boxAround(inputIn(container)).getBoundingClientRect()
    const label = [...container.querySelectorAll('div')]
      .find(
        (node) => node.textContent === 'Label' && node.children.length === 0,
      )
      ?.getBoundingClientRect()

    expect(box.height).toBe(48)
    expect(label).toBeDefined()
    expect(Math.round(box.top - (label?.bottom ?? 0))).toBe(6)
  })

  it('draws a text area at least 96dp tall', async () => {
    const container = await mounted('text-area', () => (
      <TextArea label="Label" />
    ))

    expect(
      boxAround(inputIn(container)).getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(96)
  })

  it("draws SearchField's pill 48dp tall", async () => {
    const container = await mounted('search-field', () => (
      <SearchField label="Label" placeholder="Search" />
    ))

    expect(boxAround(inputIn(container)).getBoundingClientRect().height).toBe(
      48,
    )
  })

  it('keeps the value where it was as an error arrives', async () => {
    const container = await mounted('text-field-error', (invalid) => (
      <TextField
        defaultValue="Value"
        error={invalid ? 'Problem' : undefined}
        label="Label"
      />
    ))
    const input = inputIn(container)
    const before = {
      box: boxAround(input).getBoundingClientRect().toJSON() as unknown,
      input: input.getBoundingClientRect().toJSON() as unknown,
    }
    control.invalid?.(true)
    await settled()

    // The error arrived: its border is the 2dp one.
    expect(getComputedStyle(boxAround(input)).borderTopWidth).toBe('2px')
    expect({
      box: boxAround(input).getBoundingClientRect().toJSON() as unknown,
      input: input.getBoundingClientRect().toJSON() as unknown,
    }).toEqual(before)
  })

  // Each stepper's target is its own box, 32 by 24, over the box's border,
  // with no hitSlop, which Android cuts at the parent's bounds; what it
  // draws, its face, stays inside the border.
  it.each([
    ['at rest', false, 1],
    ['under an error', true, 2],
  ])(
    "stacks NumberField's steppers as 32 by 24 targets %s",
    async (_name, invalid, border) => {
      const container = await mounted('number-field', (shown) => (
        <NumberField error={shown ? 'Problem' : undefined} label="Label" />
      ))
      if (invalid) {
        control.invalid?.(true)
        await settled()
      }
      const box = boxAround(inputIn(container)).getBoundingClientRect()
      const up = container.querySelector('[aria-label="Increase Label"]')
      const down = container.querySelector('[aria-label="Decrease Label"]')
      const upTarget = up?.getBoundingClientRect()
      const downTarget = down?.getBoundingClientRect()
      const upFace = up?.firstElementChild?.getBoundingClientRect()
      const downFace = down?.firstElementChild?.getBoundingClientRect()

      expect(upTarget?.width).toBe(32)
      expect(upTarget?.height).toBe(24)
      expect(downTarget?.height).toBe(24)
      expect(upTarget?.top).toBe(box.top)
      expect(downTarget?.bottom).toBe(box.bottom)
      expect(upTarget?.right).toBe(box.right - border)
      expect(upFace?.top).toBe(box.top + border)
      expect(upFace?.height).toBe(24 - border)
      expect(downFace?.bottom).toBe(box.bottom - border)
    },
  )

  // The stepper's face draws the focus ring, inside the border, so the
  // target that takes the focus has to keep the browser's own `auto` ring
  // off, which would otherwise fall over the box's border.
  it('draws no browser ring round a keyboard-focused stepper', async () => {
    const container = await mounted('number-field-focus', () => (
      <NumberField defaultValue={3} label="Label" />
    ))
    const input = inputIn(container)
    if (!(input instanceof HTMLElement)) {
      throw new TypeError('expected an HTML input')
    }
    input.focus()
    await userEvent.keyboard('{Tab}')
    await settled()
    const focused = document.activeElement

    expect(focused?.getAttribute('aria-label')).toMatch(
      /^(?:De|In)crease Label$/u,
    )
    expect(focused?.matches(':focus-visible')).toBe(true)
    expect(focused && getComputedStyle(focused).outlineStyle).not.toBe('auto')
  })
})
