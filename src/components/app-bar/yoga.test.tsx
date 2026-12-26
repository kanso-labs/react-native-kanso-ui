import type { TestInstance } from 'test-renderer'

import { afterEach, beforeAll, describe, expect, it } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Dimensions, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import type { Laid } from '../../testing/yoga'

import { AppBar } from '.'
import { useAppBarCollapse } from '../../hooks/useAppBarCollapse'
import { layoutOf, loadLayout } from '../../testing/yoga'

// Where a collapsing bar's views lie, as Yoga lays them out on a device; see
// src/testing/yoga.ts. The bar is its top bar alone to the column it is in,
// so the scroll view starts at the collapsed bar's foot, and the page head
// hangs over the scroll view's top.
//
// The safe area's provider has to end with the top bar too. Android gives it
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

async function rendered(tall?: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale: 1, width: PHONE },
    window: { ...INITIAL.window, fontScale: 1, width: PHONE },
  })
  await render(<Screen />)
  if (tall !== undefined) {
    await fireEvent(view('app-bar-head'), 'layout', {
      nativeEvent: { layout: { height: tall, width: PHONE, x: 0, y: TOP_BAR } },
    })
  }
  laid = layoutOf(screen.root)
  laid.layout(PHONE, HEIGHT)
  return laid
}

function Screen() {
  const { bar, scrollView } = useAppBarCollapse()

  return (
    <View style={styles.window}>
      <AppBar
        {...bar}
        headline="Headline"
        size="lg"
        subtitle="Supporting line"
        testID="bar"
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
  it('takes its top bar’s height of the column, whatever its head’s', async () => {
    const tree = await rendered(HEAD + 52)

    expect(tree.boxOf(view('bar'))).toMatchObject({ height: TOP_BAR, top: 0 })
    expect(tree.boxOf(view('scroller'))).toMatchObject({
      height: HEIGHT - TOP_BAR,
      top: TOP_BAR,
    })
  })

  it('hangs its head from its foot, across the bar', async () => {
    const tree = await rendered()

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
    const areas: TestInstance[] = []
    for (
      let above = view('app-bar-head').parent;
      above !== null && above.props.testID !== 'bar';
      above = above.parent
    ) {
      if (above.type !== 'View') {
        areas.push(above)
      }
    }

    expect(areas.map(({ type }) => type)).toEqual([
      'RNCSafeAreaView',
      'RNCSafeAreaProvider',
    ])
    for (const area of areas) {
      const box = tree.boxOf(area)
      expect(box.top + box.height).toBe(TOP_BAR)
    }
  })
})
