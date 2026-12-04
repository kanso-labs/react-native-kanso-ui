/// <reference lib="dom" />
import type { ReactElement } from 'react'
import type { RootTag } from 'react-native'

import { useEffect, useState } from 'react'
import { AppRegistry } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'

import { PersonGlyph } from '../glyphs'
import { Badge } from './badge'
import { List } from './list'
import { ListItem } from './list-item'
import { Separator } from './separator'
import { Table } from './table'

// The content family's measurements, which need layout: Kanso's 60dp and
// 44dp rows, the List's hairline inside a row's height, a selected row as
// tall and as wide as it was, the Table's 40dp header and 44dp rows, the
// badge's count over its icon without widening it, and the now line's
// inset. Jest lays nothing out, so this is pinned here, in Chromium through
// `npm run test:storybook`, where React Native Web draws the family and the
// browser measures it, as src/components/inputs-layout.browser.test.tsx pins
// the inputs family.

// What the test hands the view it renders, once it has mounted.
const control: { set?: (on: boolean) => void } = {}

const containers: HTMLElement[] = []

// Hoisted so neither selection is a new array on every render.
const FIRST = ['first']
const NONE: string[] = []

// A badge stretches across a column it sits in on its own, so a call site
// placing one there holds it at its own width.
const AT_OWN_WIDTH = { alignSelf: 'flex-start' } as const

afterEach(() => {
  for (const container of containers.splice(0)) {
    container.remove()
  }
})

// The box of the element with `testID`.
function boxOf(container: HTMLElement, id: string) {
  const found = container.querySelector(`[data-testid="${id}"]`)
  if (found === null) {
    throw new Error(`expected ${id}`)
  }
  return found.getBoundingClientRect()
}

// Renders `draw` with whether a case's switch is on, into a container of its
// own, at a phone's width.
async function mounted(name: string, draw: (on: boolean) => ReactElement) {
  function Harness() {
    const [on, setOn] = useState(false)

    useEffect(() => {
      control.set = setOn
    }, [])

    return draw(on)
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

// The row holding a title: the nearest element around it as tall as a row.
function rowHolding(container: HTMLElement, title: string, height = 44) {
  const text = [...container.querySelectorAll('div')].find(
    (node) => node.textContent === title && node.children.length === 0,
  )
  let node = text?.parentElement ?? null
  while (node !== null) {
    if (node.getBoundingClientRect().height >= height) {
      return node
    }
    node = node.parentElement
  }
  throw new Error(`expected a row holding ${title}`)
}

// A frame for React Native Web to apply the styles a render set, and one for
// the browser to lay them out, once the fonts load.
async function settled() {
  await document.fonts.ready
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => setTimeout(resolve, 100))
}

describe("the content family's layout", () => {
  it.each([
    ['default', 60],
    ['compact', 44],
  ] as const)('draws a %s row %idp tall', async (density, height) => {
    const container = await mounted(`list-item-${density}`, () => (
      <ListItem density={density} testID="row">
        Headline
      </ListItem>
    ))

    expect(boxOf(container, 'row').height).toBe(height)
  })

  it("draws a List's hairline inside its rows' 60dp", async () => {
    const container = await mounted('list', () => (
      <List aria-label="Label" scrollEnabled={false}>
        <List.Item id="first">First item</List.Item>
        <List.Item id="second">Second item</List.Item>
      </List>
    ))
    const first = rowHolding(container, 'First item', 60)
    const second = rowHolding(container, 'Second item', 60)

    expect(first.getBoundingClientRect().height).toBe(60)
    expect(second.getBoundingClientRect().height).toBe(60)
    expect(getComputedStyle(first).borderTopWidth).toBe('0px')
    expect(getComputedStyle(second).borderTopWidth).toBe('1px')
    // No padding above the first row.
    expect(first.getBoundingClientRect().top).toBe(
      container.getBoundingClientRect().top,
    )
  })

  it('keeps a selected row as tall and as wide as it was', async () => {
    const container = await mounted('list-selected', (on) => (
      <List
        aria-label="Label"
        scrollEnabled={false}
        selectedKeys={on ? FIRST : NONE}
        selectionMode="single"
      >
        <List.Item id="first" supporting="Supporting line">
          A title long enough that its semibold weight might wrap it
        </List.Item>
      </List>
    ))
    const title = 'A title long enough that its semibold weight might wrap it'
    const before = rowHolding(container, title, 60).getBoundingClientRect()
    control.set?.(true)
    await settled()
    const after = rowHolding(container, title, 60).getBoundingClientRect()

    expect(after.width).toBe(before.width)
    expect(after.height).toBe(before.height)
  })

  it("draws a Table's header 40dp and its rows 44dp", async () => {
    const container = await mounted('table', () => (
      <Table aria-label="Label" scrollEnabled={false}>
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
          <Table.Column align="end" id="colValue">
            Value
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
            <Table.Cell align="end">01</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>
    ))

    expect(
      rowHolding(container, 'Label', 40).getBoundingClientRect().height,
    ).toBe(40)
    expect(
      rowHolding(container, 'First item', 44).getBoundingClientRect().height,
    ).toBe(44)
  })

  it("hangs a badge's count over its icon without widening it", async () => {
    const container = await mounted('badge', () => (
      <Badge count={3} style={AT_OWN_WIDTH} testID="badge">
        <PersonGlyph testID="icon" />
      </Badge>
    ))
    const badge = boxOf(container, 'badge')
    const icon = boxOf(container, 'icon')
    const count = [...container.querySelectorAll('div')]
      .find((node) => node.textContent === '3' && node.children.length === 0)
      ?.parentElement?.getBoundingClientRect()

    expect(badge.width).toBe(icon.width)
    expect(count?.height).toBe(20)
    expect(count?.top).toBe(icon.top - 2)
    expect(count?.left).toBe(icon.right - 12)
  })

  it('insets the now line 16dp at both ends', async () => {
    const container = await mounted('now-line', () => (
      <Separator inset="both" label="Now" testID="now" />
    ))
    const line = boxOf(container, 'now')
    const outer = container.getBoundingClientRect()

    expect(line.left - outer.left).toBe(16)
    expect(outer.right - line.right).toBe(16)
    expect(line.height).toBeGreaterThanOrEqual(26)
  })
})
