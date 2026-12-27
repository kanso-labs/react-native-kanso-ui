import type { TestInstance } from 'test-renderer'

import { afterEach, beforeAll, describe, expect, it } from '@jest/globals'
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { Dimensions, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import type { AppBarProps } from '.'
import type { Laid } from '../../testing/yoga'

import { AppBar } from '.'
import { PlusGlyph } from '../../glyphs'
import { useAppBarCollapse } from '../../hooks/useAppBarCollapse'
import { layoutOf, loadLayout } from '../../testing/yoga'
import { Button } from '../button'
import { IconButton } from '../icon-button'

// Where a collapsing bar's views lie, as Yoga lays them out on a device; see
// src/testing/yoga.ts. The bar takes its top bar's height of the column it is
// in, so the scroll view starts at the collapsed bar's foot, and its box
// holds the page head, over the scroll view's top: Android looks for what is
// under a screen reader's finger only inside the boxes that hold it.
//
// The safe area's provider has to end with the top bar. Android gives it
// no `pointerEvents`: the property is `ReactViewManager`'s, and the provider's
// manager is not one. It takes every touch in its box, so one that held the
// head would keep the content under a collapsed bar from being pressed or
// dragged.

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}
const PHONE = 412
const HEIGHT = 800
const TOP_BAR = 56
// A large bar's page head with a subtitle, at the text's own size.
const HEAD = 106
// The narrowest phone, and `t-section`'s line.
const NARROW = 360
const LINE = 28

const BACK = (
  <IconButton aria-label="Back">
    <View />
  </IconButton>
)
const ACTIONS = (
  <>
    <IconButton aria-label="First">
      <View />
    </IconButton>
    <IconButton aria-label="Second">
      <View />
    </IconButton>
  </>
)

const ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} testID="action">
    Add item
  </Button>
)
const LARGE = (
  <Button collapsesLabel icon={<PlusGlyph />} size="lg" testID="action">
    Add item
  </Button>
)
const SMALL = (
  <Button collapsesLabel icon={<PlusGlyph />} size="xs" testID="action">
    Add item
  </Button>
)
const SQUARE = (
  <IconButton aria-label="Add item">
    <View />
  </IconButton>
)

const styles = StyleSheet.create({
  scroller: { flex: 1 },
  window: { height: HEIGHT },
})

let laid: Laid | undefined

beforeAll(async () => {
  await loadLayout()
})

afterEach(() => {
  laid?.release()
  laid = undefined
  Dimensions.set(INITIAL)
})

// The bar's one safe area, or the view in it.
function area(type: string): TestInstance {
  const found = view('bar')
    .queryAll((inside) => inside.type === type)
    .at(0)
  if (found === undefined) {
    throw new TypeError(`expected ${type}`)
  }
  return found
}

async function rendered(
  props: Partial<AppBarProps> & { readonly initialOffset?: number } = {},
  { fontScale = 1, width = PHONE } = {},
) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale, width },
    window: { ...INITIAL.window, fontScale, width },
  })
  await render(<Screen {...props} />)
  laid = layoutOf(screen.root)
  laid.layout(width, HEIGHT)
  return laid
}

function Screen({
  initialOffset,
  ...props
}: Partial<AppBarProps> & { readonly initialOffset?: number }) {
  const { bar, scrollView } = useAppBarCollapse({ initialOffset })

  return (
    <View style={styles.window}>
      <AppBar
        {...bar}
        headline="Headline"
        size="lg"
        subtitle="Supporting line"
        testID="bar"
        {...props}
      />
      <Animated.ScrollView
        {...scrollView}
        style={styles.scroller}
        testID="scroller"
      />
    </View>
  )
}

function view(testID: string): TestInstance {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

describe('a collapsing AppBar in Yoga', () => {
  it('takes its top bar’s height of the column', async () => {
    const tree = await rendered()

    expect(tree.boxOf(view('scroller'))).toMatchObject({
      height: HEIGHT - TOP_BAR,
      top: TOP_BAR,
    })
  })

  it('holds its head, under the top bar and across it', async () => {
    const tree = await rendered()

    expect(tree.boxOf(view('bar'))).toMatchObject({
      height: TOP_BAR + HEAD,
      top: 0,
    })
    expect(tree.boxOf(view('app-bar-head'))).toEqual({
      height: HEAD,
      left: 0,
      top: TOP_BAR,
      width: PHONE,
    })
  })

  it('draws its paper to the foot of its head', async () => {
    const tree = await rendered()

    expect(tree.boxOf(view('app-bar-paper'))).toMatchObject({
      height: TOP_BAR + HEAD,
      top: 0,
    })
  })

  it('ends the safe area with the top bar, off the content', async () => {
    const tree = await rendered()
    const provider = area('RNCSafeAreaProvider')
    const box = tree.boxOf(provider)

    expect(box.top + box.height).toBe(TOP_BAR)
    expect(
      provider.queryAll((inside) => inside === view('app-bar-head')),
    ).toEqual([])
  })

  it('clears a notch at either side in its head as in its row', async () => {
    await rendered()
    await fireEvent(area('RNCSafeAreaProvider'), 'insetsChange', {
      nativeEvent: {
        frame: { height: TOP_BAR, width: PHONE, x: 0, y: 0 },
        insets: { bottom: 0, left: 40, right: 24, top: 0 },
      },
    })
    laid?.release()
    laid = layoutOf(screen.root)
    laid.layout(PHONE, HEIGHT)

    expect(laid.boxOf(view('app-bar-head'))).toMatchObject({
      left: 40,
      width: PHONE - 40 - 24,
    })
  })

  // The harness gives a character more room than the figures of `t-section`'s
  // face take, so one that fits here fits a device. It wraps
  // a text that a device would cut, so a cut figure is two lines here.
  it.each([1, 1.3, 2, 3.1])(
    'keeps a figure on one line of its row at %d times the text size',
    async (fontScale) => {
      const tree = await rendered(
        {
          collapsedHeadline: '$1,245.32',
          headline: 'A headline that holds $1,245.32 overall',
          leading: BACK,
          subtitle: undefined,
          trailing: ACTIONS,
        },
        { fontScale, width: NARROW },
      )

      const figure = within(view('app-bar-small')).getByRole('heading', {
        includeHiddenElements: true,
      })
      const { height } = tree.boxOf(figure)
      expect(height).toBeGreaterThanOrEqual(LINE)
      expect(height).toBeLessThan(2 * LINE)
      // And the row is as tall as ever around it.
      expect(tree.boxOf(view('app-bar-cover')).height).toBe(TOP_BAR)
    },
  )

  // What the figure is measured by, which takes nothing from the row.
  it('has a copy of the figure as wide as its words, whatever the room', async () => {
    const props = {
      collapsedHeadline: 'US$ 1,245.32',
      headline: 'A headline that holds US$ 1,245.32 overall',
      subtitle: undefined,
      trailing: ACTIONS,
    }
    const wide = await rendered(props, { width: PHONE })
    const { width } = wide.boxOf(view('app-bar-measure'))
    wide.release()
    await screen.unmount()
    const narrow = await rendered(props, { width: 200 })

    expect(narrow.boxOf(view('app-bar-small')).width).toBeLessThan(width)
    expect(narrow.boxOf(view('app-bar-measure'))).toMatchObject({
      height: LINE,
      width,
    })
    expect(narrow.boxOf(view('app-bar-cover')).height).toBe(TOP_BAR)
  })

  // The room is the one beside the button as its icon, whichever it is.
  it.each([
    [1, 0],
    [1, 400],
    [2, 0],
    [2, 400],
  ])(
    'leaves the title one room beside a label that goes, at %d times the text size and an offset of %d',
    async (fontScale, initialOffset) => {
      const props = { leading: BACK, subtitle: undefined }
      const size = { fontScale, width: NARROW }
      const plain = await rendered({ ...props, trailing: SQUARE }, size)
      const room = plain.boxOf(view('app-bar-small'))
      plain.release()
      await screen.unmount()

      const first = await rendered(
        { ...props, initialOffset, trailing: ACTION },
        size,
      )
      const line = first.boxOf(view('button-label-line'))
      first.release()
      await fireEvent(view('button-label-line'), 'layout', {
        nativeEvent: { layout: { ...line, x: 0, y: 0 } },
      })
      await fireEvent(view('app-bar-small'), 'layout', {
        nativeEvent: { layout: { ...room, x: 0, y: 0 } },
      })
      laid = layoutOf(screen.root)
      laid.layout(NARROW, HEIGHT)

      expect(laid.boxOf(view('app-bar-small'))).toMatchObject({
        left: room.left,
        width: room.width,
      })
      // One line, however little of it shows, so the row is as tall.
      expect(laid.boxOf(view('button-label-line'))).toMatchObject({
        height: 20 * fontScale,
        width: line.width,
      })
      const action = laid.boxOf(view('action'))
      // Where an icon button's box ends, whose glyph is at the 16dp margin.
      expect(action.left + action.width).toBe(NARROW - 8)
      // Its icon alone is as tall as it is wide, whatever its label's height.
      expect(action).toMatchObject(
        initialOffset === 0
          ? { height: Math.max(40, line.height + 16), width: 50 + line.width }
          : { height: 40, width: 40 },
      )
      expect(laid.boxOf(view('app-bar-cover')).height).toBe(TOP_BAR)

      // Part way too, where the box is narrower than the words in it.
      laid.restyle(view('button-label-box'), { width: line.width / 3 })
      laid.layout(NARROW, HEIGHT)
      expect(laid.boxOf(view('button-label-line'))).toMatchObject({
        height: 20 * fontScale,
        width: line.width,
      })
    },
  )

  it.each([
    ['lg', LARGE, 2],
    ['md', ACTION, 2.3],
    ['md', ACTION, 3.1],
    ['xs', SMALL, 3.1],
  ])(
    'keeps a row a tall %s label made tall, as the label goes',
    async (_, trailing, fontScale) => {
      const rows: number[] = []
      const widths: number[] = []
      for (const initialOffset of [0, 400]) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one bar at a time
        const tree = await rendered(
          { initialOffset, subtitle: undefined, trailing },
          { fontScale },
        )
        const line = tree.boxOf(view('button-label-line'))
        tree.release()
        // oxlint-disable-next-line eslint/no-await-in-loop -- as above
        await fireEvent(view('button-label-line'), 'layout', {
          nativeEvent: { layout: { ...line, x: 0, y: 0 } },
        })
        laid = layoutOf(screen.root)
        laid.layout(PHONE, HEIGHT)
        rows.push(laid.boxOf(view('app-bar-cover')).height)
        widths.push(laid.boxOf(view('button-label-box')).width)
        laid.release()
        laid = undefined
        // oxlint-disable-next-line eslint/no-await-in-loop -- as above
        await screen.unmount()
      }

      // The label is there at the top, and gone from the collapsed bar.
      expect(widths[0]).toBeGreaterThan(0)
      expect(widths[1]).toBe(0)
      expect(rows[0]).toBeGreaterThan(TOP_BAR)
      expect(rows[1]).toBe(rows[0])
    },
  )

  it('grows the headline all the way in its head', async () => {
    const tree = await rendered({}, { fontScale: 1.5 })

    const headline = within(view('app-bar-large-words')).getByText('Headline')
    expect(tree.boxOf(headline).height).toBe(1.5 * 52)
  })
})
