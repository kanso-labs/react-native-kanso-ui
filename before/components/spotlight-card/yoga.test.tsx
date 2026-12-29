import type { StyleProp, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Dimensions, StyleSheet, View } from 'react-native'

import type { Box, Laid } from '../../testing/yoga'

import { SpotlightCard } from '.'
import { layoutOf, loadLayout } from '../../testing/yoga'
import { scopeFor } from '../../theme/scope'
import { breakpoints } from '../../tokens/defaults'

// The actions' widths as Yoga, the engine iOS and Android lay views out with,
// works them out, which Chromium's flexbox does not stand in for; see
// src/testing/yoga.ts. The main action spans the actions row exactly, and the
// two-up pair shares the line below it, whatever the window, and whatever
// width the card was measured at before: Yoga keeps a percentage flex basis
// from the first layout that resolves it, and React Native never clears it,
// so a main action sized that way kept a wider column's width after the
// window narrowed, and a narrower one's after it widened.

// The window as Jest sets it, which a test restores. Jest's font scale is 2,
// so the suite lays its labels out at 1, the scale the issue's screen was at.
const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// A navigation rail at the window's start, and the column beside the card's
// in a window wide enough for two panes.
const RAIL = 80
const SIDE = 360

// A phone, a tablet on its side, a narrower tablet, and a wide window.
const PHONE = 412
const TABLET = 1280
const NARROW = 960
const WIDE = 1600
const HEIGHT = 800

// The gap between the two-up actions.
const { kansoSm: PAIR_GAP } = scopeFor('light', {}).theme.spacing

const styles = StyleSheet.create({
  column: { flex: 1, padding: 24 },
  // A column sized from its content rather than from a basis of 0. It
  // shrinks too, or the side column would have no room beside it.
  growing: { flexGrow: 1, flexShrink: 1, padding: 24 },
  rail: { width: RAIL },
  side: { width: SIDE },
  window: { flexDirection: 'row', height: HEIGHT },
})

let laid: Laid | undefined

beforeAll(async () => {
  await loadLayout()
})

beforeEach(() => {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale: 1 },
    window: { ...INITIAL.window, fontScale: 1 },
  })
})

afterEach(() => {
  laid?.release()
  laid = undefined
  Dimensions.set(INITIAL)
})

// Where each action is: the main one's start edge and width, the pair's outer
// edges and widths, and whether the pair shares the line below the main one.
function actionsOf(tree: Laid) {
  const main = tree.boxOf(button('Confirm'))
  const later = tree.boxOf(button('Later'))
  const dismiss = tree.boxOf(button('Dismiss'))

  return {
    dismiss: { end: dismiss.left + dismiss.width, width: dismiss.width },
    later: { start: later.left, width: later.width },
    main: { start: main.left, width: main.width },
    pairBelow: later.top >= main.top + main.height && dismiss.top === later.top,
  }
}

// The row the card's actions wrap in: the parent of the main action's slot.
function actionsRow() {
  const row = button('Confirm').parent?.parent
  if (row == null || look(row).flexWrap !== 'wrap') {
    throw new Error('expected the actions row')
  }
  return row
}

// Lays the screen out `width` wide, as the window resizing to it would. A
// window narrower than the expanded size class has room for one pane, so the
// screen leaves out the column beside the card's.
function at(tree: Laid, width: number) {
  tree.restyle(only(hosts().filter(byTestID('window')), 'the window'), {
    width,
  })
  const side = hosts().find(byTestID('side'))
  if (side !== undefined) {
    tree.restyle(side, {
      display: width < breakpoints.expanded ? 'none' : 'flex',
    })
  }
  tree.layout(width, HEIGHT)
}

// The button whose label reads `name`.
function button(name: string) {
  return only(
    hosts().filter(
      (view) =>
        view.props.role === 'button' &&
        view
          .queryAll((text) => text.type === 'Text')
          .some((text) => text.children.includes(name)),
    ),
    `the ${name} button`,
  )
}

function byTestID(testID: string) {
  return (view: TestInstance) => view.props.testID === testID
}

// Every host view, the root first, in tree order.
function hosts(): TestInstance[] {
  const root = screen.root
  return root === null ? [] : [root, ...root.queryAll(() => true)]
}

// The measure of a two-up action's label, out of sight: its one line.
function labelMeasure(name: string) {
  return only(
    hosts().filter(
      (view) =>
        view.type === 'Text' &&
        view.props.numberOfLines === 1 &&
        view.children.includes(name),
    ),
    `the measure of ${name}`,
  )
}

// A layout event `width` wide.
function layoutEvent(width: number) {
  return { nativeEvent: { layout: { height: 0, width, x: 0, y: 0 } } }
}

function look(view: {
  readonly props: { readonly style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten(view.props.style) ?? {}
}

function only(found: readonly TestInstance[], what: string) {
  const first = found.at(0)
  if (first === undefined) {
    throw new Error(`expected ${what}`)
  }
  return first
}

async function rendered(side: boolean, grows = false) {
  await render(<Screen grows={grows} side={side} />)
  laid = layoutOf(screen.root)
  return laid
}

// The card in a window: a rail at the start, the card's column, and, where
// `side` asks, a fixed-width column beside it. The column fills what the rail
// and the side column leave, from a basis of 0, or, where `grows` asks, from
// its content's width.
function Screen({
  grows = false,
  side,
}: {
  readonly grows?: boolean
  readonly side: boolean
}) {
  return (
    <View style={styles.window} testID="window">
      <View style={styles.rail} />
      <View style={grows ? styles.growing : styles.column}>
        <SpotlightCard eyebrow="1 of 3" meta="Supporting line" title="Headline">
          <SpotlightCard.Action>Confirm</SpotlightCard.Action>
          <SpotlightCard.Action variant="tonal">Later</SpotlightCard.Action>
          <SpotlightCard.Action variant="outlined">
            Dismiss
          </SpotlightCard.Action>
        </SpotlightCard>
      </View>
      {side ? <View style={styles.side} testID="side" /> : null}
    </View>
  )
}

// Where the actions belong in `row`: the main one across it, and the pair
// half of it each, less the gap, on the line below. Yoga rounds to whole dp,
// so a half of an odd width comes out a dp either side of it.
function spanning(row: Box) {
  const half = withinADp((row.width - PAIR_GAP) / 2)

  return {
    dismiss: { end: row.left + row.width, width: half },
    later: { start: row.left, width: half },
    main: { start: row.left, width: row.width },
    pairBelow: true,
  }
}

// Matches a length within 1dp of `target`, inside `toEqual`.
function withinADp(target: number) {
  return {
    $$typeof: Symbol.for('jest.asymmetricMatcher'),
    asymmetricMatch: (actual: unknown) =>
      typeof actual === 'number' && Math.abs(actual - target) <= 1,
    toAsymmetricMatcher: () => `within 1dp of ${String(target)}`,
  }
}

describe('SpotlightCard in Yoga', () => {
  it.each<[string, number, boolean]>([
    ['a phone, beside a rail', PHONE, false],
    ['a tablet, between a rail and a fixed-width column', TABLET, true],
  ])(
    'spans the actions row with its main action, the pair below it, in %s',
    async (_name, width, side) => {
      const tree = await rendered(side)
      at(tree, width)

      expect(actionsOf(tree)).toEqual(spanning(tree.boxOf(actionsRow())))
    },
  )

  // A column sized from its content, beside a fixed-width one, laid out
  // once, with no resize.
  it('spans the row in a 1280dp window, in a column that grows from its content beside a fixed-width column, laid out once', async () => {
    const tree = await rendered(true, true)
    at(tree, TABLET)
    const row = tree.boxOf(actionsRow())

    expect(row.width).toBeLessThan(TABLET - RAIL - SIDE)
    expect(tree.boxOf(button('Confirm')).width).toBe(row.width)
    expect(actionsOf(tree)).toEqual(spanning(row))
  })

  it('spans the row in a 1280dp window, in a column narrower than the window, after a wider layout', async () => {
    const tree = await rendered(true)
    at(tree, WIDE)
    at(tree, TABLET)
    const row = tree.boxOf(actionsRow())

    expect(row.width).toBeLessThan(TABLET - RAIL - SIDE)
    expect(tree.boxOf(button('Confirm')).width).toBe(row.width)
    expect(actionsOf(tree)).toEqual(spanning(row))
  })

  it.each<[string, readonly number[]]>([
    ['narrows', [TABLET, NARROW]],
    ['widens', [NARROW, TABLET]],
    ['turns from a tablet to a phone and back', [TABLET, PHONE, TABLET]],
  ])('keeps its actions in the row as the window %s', async (_name, widths) => {
    const tree = await rendered(true)
    const laidOut = widths.map((width) => {
      at(tree, width)
      return {
        actions: actionsOf(tree),
        expected: spanning(tree.boxOf(actionsRow())),
      }
    })

    expect(laidOut.map(({ actions }) => actions)).toEqual(
      laidOut.map(({ expected }) => expected),
    )
  })

  it('spans the row with each stacked two-up action as the window narrows and widens', async () => {
    await render(<Screen side />)
    // The pair stacks once a label has no room in half the row, which the
    // card measures on a device; here the row and the labels report widths
    // that stack it.
    await fireEvent(actionsRow(), 'layout', layoutEvent(300))
    await fireEvent(labelMeasure('Later'), 'layout', layoutEvent(400))
    await fireEvent(labelMeasure('Dismiss'), 'layout', layoutEvent(400))
    const tree = layoutOf(screen.root)
    laid = tree
    const names = ['Confirm', 'Later', 'Dismiss']
    const laidOut = [WIDE, TABLET, WIDE].map((width) => {
      at(tree, width)
      const row = tree.boxOf(actionsRow())
      return names.map((name) => {
        const action = tree.boxOf(button(name))
        return {
          actual: { start: action.left, width: action.width },
          expected: { start: row.left, width: row.width },
        }
      })
    })

    expect(laidOut.flat().map(({ actual }) => actual)).toEqual(
      laidOut.flat().map(({ expected }) => expected),
    )
  })
})
