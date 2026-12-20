import type { TestInstance } from 'test-renderer'

import { afterEach, beforeAll, describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { Dimensions, StyleSheet, View } from 'react-native'

import type { Laid } from '../../testing/yoga'

import { Timeline } from '.'
import { layoutOf, loadLayout } from '../../testing/yoga'
import { scopeFor } from '../../theme/scope'

// The now mark's line as Yoga, the engine iOS and Android lay views out with,
// works it out, which Chromium's flexbox does not stand in for; see
// src/testing/yoga.ts. The line ends where the rows' content ends, inside the
// row's end padding, side by side with the time column or stacked: under
// React Native's errata Yoga stretches a growing child's flex basis to its
// whole container, so a track that could not shrink drew its line past the
// row's end padding by the width of the time column beside it.

// The window as Jest sets it, which a test restores.
const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// A phone's window, and the screen's own padding either side of the
// timeline.
const PHONE = 412
const SCREEN_PADDING = 16

// The row's padding either side.
const { kansoLg: ROW_PADDING } = scopeFor('light', {}).theme.spacing

const styles = StyleSheet.create({
  screen: { paddingHorizontal: SCREEN_PADDING, width: PHONE },
})

const at = (hours: number, minutes = 0) => new Date(2026, 0, 5, hours, minutes)

let laid: Laid | undefined

beforeAll(async () => {
  await loadLayout()
})

afterEach(() => {
  laid?.release()
  laid = undefined
  Dimensions.set(INITIAL)
})

// Every host view, the root first, in tree order.
function hosts(): TestInstance[] {
  const root = screen.root
  return root === null ? [] : [root, ...root.queryAll(() => true)]
}

// The now mark's line: of the views it draws with nothing inside, the dot
// and the line, the widest, in either layout.
function lineOf(tree: Laid) {
  return tree.boxOf(lineViewOf(tree))
}

function lineViewOf(tree: Laid) {
  const views = nowRow().queryAll(
    (view) => view.type === 'View' && view.children.length === 0,
  )
  return views.reduce((widest, view) =>
    tree.boxOf(view).width > tree.boxOf(widest).width ? view : widest,
  )
}

// The now mark: the element a screen reader meets, labelled "Now, …".
function nowRow() {
  const row = hosts().find(
    (view) =>
      typeof view.props['aria-label'] === 'string' &&
      view.props['aria-label'].startsWith('Now'),
  )
  if (row === undefined) {
    throw new Error('expected the now mark')
  }
  return row
}

// The window a phone reports at `fontScale`.
function phoneAt(fontScale: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale, width: PHONE },
    window: { ...INITIAL.window, fontScale, width: PHONE },
  })
}

async function rendered() {
  await render(
    <View style={styles.screen}>
      <Timeline now={at(8, 48)}>
        <Timeline.Item state="done" time={at(7, 25)}>
          Morning entry
        </Timeline.Item>
        <Timeline.Item state="next" time={at(8, 15)}>
          Midday entry
        </Timeline.Item>
        <Timeline.Item state="next" time={at(18)}>
          Evening entry
        </Timeline.Item>
      </Timeline>
    </View>,
  )
  laid = layoutOf(screen.root)
  laid.layout(PHONE, 800)
  return laid
}

// The end edge of the text a row draws its title in.
function titleEnd(tree: Laid, title: string) {
  const text = hosts().find(
    (view) => view.type === 'Text' && view.children.includes(title),
  )
  if (text === undefined) {
    throw new Error(`expected the title ${title}`)
  }
  const box = tree.boxOf(text)
  return box.left + box.width
}

describe('Timeline in Yoga', () => {
  it('ends the now line at the rows’ content end, inside the row’s end padding, at font scale 1', async () => {
    phoneAt(1)
    const tree = await rendered()
    const row = tree.boxOf(nowRow())
    const line = lineOf(tree)
    const end = row.left + row.width - ROW_PADDING

    expect(row.left + row.width).toBe(PHONE - SCREEN_PADDING)
    expect(line.left + line.width).toBe(end)
  })

  it('ends the now line where the rows’ titles end, at font scale 1', async () => {
    phoneAt(1)
    const tree = await rendered()
    const line = lineOf(tree)

    expect(line.left + line.width).toBe(titleEnd(tree, 'Midday entry'))
  })

  it('ends the now line inside the row when stacked, at font scale 2', async () => {
    phoneAt(2)
    const tree = await rendered()
    const row = tree.boxOf(nowRow())
    const line = lineOf(tree)

    // Stacked, the line is drawn under the pill, out of the row's flow.
    expect(StyleSheet.flatten(lineViewOf(tree).props.style)).toMatchObject({
      position: 'absolute',
    })
    expect(line.left + line.width).toBe(row.left + row.width - ROW_PADDING)
  })
})
