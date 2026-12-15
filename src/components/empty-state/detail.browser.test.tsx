/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import type { KuiTheme } from '../../tokens/defaults'

import { EmptyState } from '.'
import { ThemeScope } from '../../theme-scope'
import { LARGE_TEXT, RIGHT_TO_LEFT } from '../../theming/samples'
import { Link } from '../link'

// A done EmptyState's detail line as laid out, which Jest cannot measure:
// the row at its 72dp two-line height, the detail under the line and
// starting where it starts, after the check; at the check's side right to
// left; the row growing to hold both lines, wrapped rather than cut off, in
// a narrow column at the default and a large text size; and the Link inside
// it a Tab stop. In Chromium, through `npm run test:storybook`.

const containers: HTMLElement[] = []

// A phone's column, and one narrower than the long lines.
const PHONE = 360
const NARROW = 240

// No writing direction of its own: the page's, left to right.
const LEFT_TO_RIGHT = {}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

const LONG_LINE = 'Everything in this list has been taken care of'
const LONG_DETAIL =
  'Internationalisation, accessibility and documentation are next'

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// Where the row, its check and its two lines are drawn.
function boxesOf(container: HTMLElement) {
  const check = container.querySelector('svg')
  if (check === null) {
    throw new TypeError('expected a check')
  }

  return {
    check: check.getBoundingClientRect(),
    detail: textOf(container, 'Detail line').getBoundingClientRect(),
    line: textOf(container, 'Supporting line').getBoundingClientRect(),
    row: elementOf(container, 'state').getBoundingClientRect(),
  }
}

function elementOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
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

// The outermost text holding `text`, as the row draws each line.
function textOf(container: HTMLElement, text: string) {
  const found = [...container.querySelectorAll('div, span')].find(
    (each) =>
      each instanceof HTMLElement &&
      each.textContent === text &&
      !(each.parentElement?.textContent === text),
  )
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected the text ${text}`)
  }
  return found
}

describe("a done EmptyState's detail line, laid out", () => {
  it('stands the row at 72dp, the detail under the line and after the check', async () => {
    const container = await mounted(
      'detail-left-to-right',
      <View {...LEFT_TO_RIGHT}>
        <EmptyState
          description="Supporting line"
          detail="Detail line"
          kind="done"
          testID="state"
        />
      </View>,
    )
    const { check, detail, line, row } = boxesOf(container)

    expect(row.height).toBe(72)
    expect(detail.top).toBeGreaterThanOrEqual(line.bottom)
    expect(detail.left).toBe(line.left)
    expect(line.left).toBeGreaterThan(check.right)
    expect(check.left).toBeLessThan(row.left + 40)
  })

  it('draws the check at the right and the lines to its left, right to left', async () => {
    const container = await mounted(
      'detail-right-to-left',
      <View {...RIGHT_TO_LEFT}>
        <EmptyState
          description="Supporting line"
          detail="Detail line"
          kind="done"
          testID="state"
        />
      </View>,
    )
    const { check, detail, line, row } = boxesOf(container)

    expect(row.height).toBe(72)
    expect(detail.top).toBeGreaterThanOrEqual(line.bottom)
    expect(detail.right).toBe(line.right)
    expect(line.right).toBeLessThan(check.left)
    expect(check.right).toBeGreaterThan(row.right - 40)
  })

  it('keeps the one-line 56dp row without a detail', async () => {
    const container = await mounted(
      'detail-none',
      <EmptyState description="Supporting line" kind="done" testID="state" />,
    )

    expect(elementOf(container, 'state').getBoundingClientRect().height).toBe(
      56,
    )
  })

  it.each([
    ['the default text size', NO_THEME],
    ['a large text size', LARGE_TEXT],
  ] as const)(
    'grows the row to hold both lines, wrapped, in a narrow column, at %s',
    async (name, theme) => {
      const container = await mounted(
        `detail-long-${name}`,
        <ThemeScope theme={theme}>
          <EmptyState
            description={LONG_LINE}
            detail={LONG_DETAIL}
            kind="done"
            testID="state"
          />
        </ThemeScope>,
        NARROW,
      )
      const row = elementOf(container, 'state').getBoundingClientRect()

      expect(row.width).toBeLessThanOrEqual(NARROW)
      expect(row.height).toBeGreaterThan(72)
      for (const text of [
        textOf(container, LONG_LINE),
        textOf(container, LONG_DETAIL),
      ]) {
        const drawn = text.getBoundingClientRect()

        expect(drawn.right).toBeLessThanOrEqual(row.right)
        expect(drawn.bottom).toBeLessThanOrEqual(row.bottom)
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
      }
    },
  )

  it('makes a Link in the detail a Tab stop', async () => {
    const container = await mounted(
      'detail-link',
      <EmptyState
        description="Supporting line"
        detail={
          <>
            Next: <Link href="#next">Label</Link>
          </>
        }
        kind="done"
        testID="state"
      />,
    )
    // A Link is a focusable span with the link role under React Native Web.
    const link = [...container.querySelectorAll('[role="link"]')].find(
      (each): each is HTMLElement =>
        each instanceof HTMLElement && each.textContent === 'Label',
    )

    expect(link?.tabIndex).toBe(0)
    link?.focus()
    expect(document.activeElement).toBe(link)
  })
})
