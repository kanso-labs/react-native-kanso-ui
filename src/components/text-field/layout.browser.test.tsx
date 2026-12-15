/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { TextField } from '.'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'

// The two presets' layout and their focus, which need a browser: the password
// toggle at the box's end, either way round, a real click on it leaving
// focus and the selection in the input, Tab reaching it after the input, and
// a one-time code reading left to right under a right-to-left layout and
// staying whole at a large text size. Jest lays nothing out and moves no
// focus, so this is pinned here, in Chromium through `npm run test:storybook`,
// where React Native Web draws the field and the browser measures it.

const containers: HTMLElement[] = []

// A phone's column.
const PHONE = 360

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

function inputOf(container: HTMLElement) {
  const found = container.querySelector('input')
  if (!(found instanceof HTMLInputElement)) {
    throw new TypeError('expected the input')
  }
  return found
}

// Renders `element` into a container of its own, `width` wide.
async function mounted(name: string, element: ReactElement, width = PHONE) {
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

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

function toggleOf(container: HTMLElement) {
  const found = container.querySelector('[aria-label="Show password"]')
  if (!(found instanceof HTMLElement)) {
    throw new TypeError('expected the toggle')
  }
  return found
}

describe('the password toggle', () => {
  it("sits at the box's end, after the input", async () => {
    const container = await mounted(
      'password-end',
      <TextField defaultValue="Value" label="Label" passwordToggle />,
    )
    const input = inputOf(container).getBoundingClientRect()
    const toggle = toggleOf(container).getBoundingClientRect()

    expect(toggle.left).toBeGreaterThanOrEqual(input.right)
    expect(toggle.width).toBe(32)
    expect(toggle.height).toBe(32)
  })

  it("sits at the box's start edge, on the left, right to left", async () => {
    const container = await mounted(
      'password-rtl',
      <View {...RIGHT_TO_LEFT}>
        <TextField defaultValue="Value" label="Label" passwordToggle />
      </View>,
    )
    const input = inputOf(container).getBoundingClientRect()
    const toggle = toggleOf(container).getBoundingClientRect()

    expect(toggle.right).toBeLessThanOrEqual(input.left)
  })

  // A mouse's press would focus the button by default, taking focus, the
  // caret and the selection out of the input.
  it('leaves focus and the selection in the input through a click', async () => {
    const container = await mounted(
      'password-click',
      <TextField defaultValue="Password" label="Label" passwordToggle />,
    )
    const input = inputOf(container)
    input.focus()
    input.setSelectionRange(2, 6)
    await userEvent.click(toggleOf(container))
    await settled()

    expect(input.type).toBe('text')
    expect(document.activeElement).toBe(input)
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 6])
    await userEvent.click(toggleOf(container))
    await settled()

    expect(input.type).toBe('password')
    expect(document.activeElement).toBe(input)
  })

  it('is the Tab stop after the input, and keeps focus when pressed', async () => {
    const container = await mounted(
      'password-tab',
      <TextField defaultValue="Password" label="Label" passwordToggle />,
    )
    const input = inputOf(container)
    input.focus()
    await userEvent.keyboard('{Tab}')

    expect(document.activeElement).toBe(toggleOf(container))
    await userEvent.keyboard('{Enter}')
    await settled()

    expect(input.type).toBe('text')
    expect(document.activeElement).toBe(toggleOf(container))
  })
})

describe('a one-time code', () => {
  it('reads left to right under a right-to-left layout', async () => {
    const container = await mounted(
      'code-rtl',
      <View {...RIGHT_TO_LEFT}>
        <TextField defaultValue="123456" label="Label" oneTimeCode={6} />
      </View>,
    )
    const input = inputOf(container)

    expect(input.getAttribute('dir')).toBe('ltr')
    expect(getComputedStyle(input).direction).toBe('ltr')
  })

  it.each([
    ['the default text size', {}],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    'keeps its six digits whole in a phone column, at %s',
    async (name, theme) => {
      const container = await mounted(
        `code-${name}`,
        <ThemeScope theme={theme}>
          <TextField defaultValue="123456" label="Label" oneTimeCode={6} />
        </ThemeScope>,
      )
      const input = inputOf(container)

      expect(input.value).toBe('123456')
      expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
    },
  )
})

describe('a password field at a large text size', () => {
  it('keeps a long label whole, and the toggle inside the column', async () => {
    const label =
      'A label long enough that it has nowhere left to go on one line'
    const container = await mounted(
      'password-long',
      <ThemeScope theme={LARGE_TEXT}>
        <TextField
          defaultValue="Value"
          label={label}
          passwordToggle
        />
      </ThemeScope>,
    )
    const drawn = [...container.querySelectorAll('div')].find(
      (element) => element.textContent === label,
    )
    if (drawn === undefined) {
      throw new TypeError('expected the label')
    }

    expect(drawn.scrollWidth).toBeLessThanOrEqual(drawn.clientWidth)
    expect(toggleOf(container).getBoundingClientRect().right).toBeLessThanOrEqual(
      container.getBoundingClientRect().right,
    )
  })
})
