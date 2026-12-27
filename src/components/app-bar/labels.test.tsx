import type { ReactNode } from 'react'
import type * as Reanimated from 'react-native-reanimated'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { Profiler } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { getAnimatedStyle } from 'react-native-reanimated'

import type { AppBarProps } from '.'

import { AppBar } from '.'
import { ButtonStylesContext } from '../../button/slots'
import { PlusGlyph } from '../../glyphs'
import { useAppBarCollapse } from '../../hooks/useAppBarCollapse'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { Button } from '../button'
import { ButtonGroup } from '../button-group'
import { Tooltip } from '../tooltip'

// `collapsesLabel` in a bar: what the button, its slot and the row's headline
// do as the bar collapses. The widths are told by layout events, since Jest
// lays nothing out; yoga.test.tsx and the browser's test lay them out.

let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<typeof Reanimated>('react-native-reanimated'),
  __esModule: true,
  useReducedMotion: () => mockReducedMotion,
}))

const { motion, spacing, typography } = scopeFor('light', {}).theme

const PLUS = <PlusGlyph />
const HEAD = 84
// Where the headlines start to change over, at Jest's text size of twice.
const FROM = spacing.kansoSm + 0.25 * typography.tDisplayLineHeight * 2
const PASSED = Math.ceil(FROM) + 1
// The label's line, with the gap before it and the room after it, and the room
// before the icon that goes with it: 20dp of padding less 10 beside the icon.
const LINE = 100
const LEAD = 10
const LABELS = LINE + LEAD
// The room between the slots.
const ROOM = 220
// Material Design's touch target.
const TARGET = 48

const ACTION = (
  <Button collapsesLabel icon={PLUS} testID="action">
    Add item
  </Button>
)

const PLAIN = <Button icon={PLUS}>Add item</Button>
// What a component that draws its own button lays over it.
const STYLES = { height: 48 }

function button(): TestInstance {
  return screen.getByTestId('action')
}

function draws(testID: string) {
  return getAnimatedStyle(hidden(testID))
}

function hidden(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

// The label's box and the room before the icon, as wide as they are drawn.
function label() {
  const box = draws('button-label-box')
  return {
    lead: draws('button-label-lead').width,
    opacity: box.opacity,
    width: box.width,
  }
}

async function lay(testID: string, width: number, height = 20) {
  await fireEvent(hidden(testID), 'layout', {
    nativeEvent: { layout: { height, width, x: 0, y: 0 } },
  })
}

function Noun() {
  return <>{' item'}</>
}

// How much of the slot the row takes back, its gap put aside.
function reach() {
  const { marginLeft, marginRight } = draws('app-bar-reach')
  return -Number(marginLeft) - Number(marginRight) - spacing.kansoXs
}

async function run(ms = 0) {
  await act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function Screen({
  initialOffset,
  ...props
}: Partial<AppBarProps> & { readonly initialOffset?: number }) {
  const { bar, scrollView } = useAppBarCollapse({ initialOffset })

  return (
    <ThemeScope>
      <AppBar
        headline="Headline"
        size="lg"
        trailing={ACTION}
        {...props}
        {...bar}
      />
      <Animated.ScrollView {...scrollView} testID="scroller" />
    </ThemeScope>
  )
}

async function scroll(offset: number) {
  await fireEvent.scroll(screen.getByTestId('scroller'), {
    nativeEvent: {
      contentInset: { bottom: 0, left: 0, right: 0, top: 0 },
      contentOffset: { x: 0, y: offset },
      contentSize: { height: 2000, width: 400 },
      layoutMeasurement: { height: 600, width: 400 },
      zoomScale: 1,
    },
  })
  await run()
}

async function show(props: Parameters<typeof Screen>[0] = {}, room = ROOM) {
  await render(<Screen {...props} />)
  await run()
  await lay('button-label-line', LINE)
  await lay('app-bar-small', room)
  await run()
}

function small() {
  return Number(draws('app-bar-small').opacity)
}

beforeEach(() => {
  jest.useFakeTimers()
  mockReducedMotion = false
})

afterEach(() => {
  jest.useRealTimers()
})

describe('a button that collapses its label in an AppBar', () => {
  it('has its label at the top, over the row’s empty middle', async () => {
    await show()

    expect(label()).toEqual({ lead: LEAD, opacity: 1, width: LINE })
    expect(reach()).toBe(LABELS)
  })

  it('gives it up as the headlines start to change over, over the token', async () => {
    await show()
    await scroll(Math.floor(FROM))
    await run(1000)
    expect(label().width).toBe(LINE)

    await scroll(PASSED)
    await run(motion.durationMedium1 / 2)
    const { lead, opacity, width } = label()
    expect(width).toBeLessThan(LINE)
    expect(width).toBeGreaterThan(0)
    // Every part of it is as far as the others.
    expect(Number(width) / LINE).toBeCloseTo(Number(opacity))
    expect(Number(lead) / LEAD).toBeCloseTo(Number(opacity))
    expect(reach()).toBeCloseTo(Number(width) + Number(lead))

    await run(motion.durationMedium1)
    expect(label()).toEqual({ lead: 0, opacity: 0, width: 0 })
    expect(reach()).toBe(0)
  })

  it('shows the row’s headline only once the label has gone', async () => {
    await show()
    await scroll(HEAD)

    let sawBoth = false
    const seen: number[] = []
    for (let frame = 0; frame < 40; frame += 1) {
      seen.push(small())
      sawBoth ||= Number(label().width) > 0 && small() > 0
      // oxlint-disable-next-line eslint/no-await-in-loop -- frame by frame
      await run(16)
    }

    expect(sawBoth).toBe(false)
    expect(small()).toBe(1)
    // It comes in from clear, rather than part way.
    expect(seen.find((opacity) => opacity > 0)).toBeLessThan(0.5)
  })

  it('has the label back only where the row’s headline has gone', async () => {
    await show()
    await scroll(HEAD)
    await run(1000)

    for (let offset = HEAD; offset >= 0; offset -= 2) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each follows the last
      await scroll(offset)
      expect(Number(label().width) > 0 && small() > 0).toBe(false)
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await run(16)
    }
    await run(1000)

    expect(label()).toEqual({ lead: LEAD, opacity: 1, width: LINE })
  })

  it('keeps the headline clear where the page turns back on the way', async () => {
    await show()
    await scroll(HEAD)
    await run(100)
    await scroll(0)
    await run(50)
    await scroll(HEAD)

    expect(small()).toBe(0)
    await run(1000)
    expect(small()).toBe(1)
    expect(label().width).toBe(0)
  })

  it('goes and comes back at once under reduced motion', async () => {
    mockReducedMotion = true
    await show()

    await scroll(HEAD)
    await run()
    expect(label().width).toBe(0)
    expect(small()).toBe(1)

    await scroll(0)
    await run()
    expect(label().width).toBe(LINE)
  })

  it('opens as its icon on a screen that opens scrolled', async () => {
    await render(<Screen initialOffset={400} />)
    expect(label()).toEqual({ lead: 0, opacity: 0, width: 0 })

    await lay('button-label-line', LINE)
    await lay('app-bar-small', ROOM)
    await run()
    expect(label()).toEqual({ lead: 0, opacity: 0, width: 0 })
    expect(small()).toBe(1)

    await scroll(0)
    await run(1000)
    expect(label().width).toBe(LINE)
  })

  it.each([
    ['gives up the height of a label the row holds', 40, 0],
    ['keeps the height of a label taller than the row', 46, 46],
  ])('%s', async (_, height, least) => {
    // Opened as its icon, so the first height drawn is none.
    await render(<Screen initialOffset={400} />)
    await lay('button-label-line', LINE, height)
    await lay('app-bar-small', ROOM)
    await run()
    expect(draws('button-label-box').height).toBe(least)

    await scroll(0)
    await run(1000)
    expect(draws('button-label-box').height).toBe(height)
  })

  it('stays its icon where the row has no room for the label', async () => {
    await show({}, LABELS - 2)

    const box: unknown = StyleSheet.flatten(
      hidden('button-label-box').props.style,
    )
    expect(box).toMatchObject({ opacity: 0, width: 0 })
    expect(reach()).toBe(0)

    // And has it at once in a window that grows.
    await lay('app-bar-small', LABELS + 2)
    await run()
    expect(label().width).toBe(LINE)
  })

  it('shows the headline by the scroll alone where the label never shows', async () => {
    await show({}, LABELS - 2)
    await scroll(HEAD)

    expect(small()).toBe(1)
  })

  it('is one button of one name throughout, to press and to hear', async () => {
    const onPress = jest.fn()
    await show({
      trailing: (
        <Button collapsesLabel icon={PLUS} onPress={onPress} testID="action">
          Add <Text>item</Text>
        </Button>
      ),
    })
    const before = button()
    expect(before).toBe(screen.getByRole('button', { name: 'Add item' }))

    await scroll(HEAD)
    await run(1000)
    expect(screen.getByRole('button', { name: 'Add item' })).toBe(before)
    // Said outright, since text nobody can see is left out of a name.
    expect(before.props['aria-label'] ?? before.props.accessibilityLabel).toBe(
      'Add item',
    )
    await fireEvent.press(before)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('is named by the words drawn where they cannot be read off it', async () => {
    await show({
      trailing: (
        <Button collapsesLabel icon={PLUS} testID="action">
          <Words />
        </Button>
      ),
    })
    const text = within(hidden('button-label-line')).getByText('Add item', {
      includeHiddenElements: true,
    })
    await fireEvent(text.parent ?? text, 'textLayout', {
      nativeEvent: { lines: [{ height: 20, text: 'Add item' }] },
    })

    expect(
      button().props['aria-label'] ?? button().props.accessibilityLabel,
    ).toBe('Add item')
  })

  it.each([
    [
      'words and a component',
      <Button collapsesLabel icon={PLUS} key="mixed" testID="action">
        Add
        <Noun />
      </Button>,
    ],
    [
      'a component, in a toggle',
      <Button
        collapsesLabel
        defaultSelected={false}
        icon={PLUS}
        key="toggle"
        testID="action"
        variant="tonal"
      >
        <Words />
      </Button>,
    ],
  ])('is named by all its label draws, from %s', async (_name, trailing) => {
    await show({ trailing })
    const text = hidden('button-label-line')
      .queryAll((inside) => typeof inside.props.onTextLayout === 'function')
      .at(0)
    if (text === undefined) {
      throw new TypeError('expected a label that tells its words')
    }
    await fireEvent(text, 'textLayout', {
      nativeEvent: { lines: [{ height: 20, text: 'Add item' }] },
    })
    await scroll(HEAD)
    await run(1000)

    expect(
      button().props['aria-label'] ?? button().props.accessibilityLabel,
    ).toBe('Add item')
  })

  it('arrives as its icon in a bar that has collapsed', async () => {
    await render(<Screen trailing={null} />)
    await lay('app-bar-small', ROOM)
    await scroll(HEAD)
    await run(1000)
    expect(small()).toBe(1)

    await screen.rerender(<Screen trailing={ACTION} />)
    await lay('button-label-line', LINE)

    expect(StyleSheet.flatten(hidden('button-label-box').props.style)).toEqual(
      expect.objectContaining({ opacity: 0, width: 0 }),
    )
    await run()
    expect(label().width).toBe(0)
    expect(small()).toBe(1)
  })

  it('gives the row its room back as it leaves the bar', async () => {
    await show()
    expect(reach()).toBe(LABELS)

    await screen.rerender(<Screen trailing={null} />)
    await screen.rerender(<Screen trailing={PLAIN} />)

    expect(
      screen.queryByTestId('app-bar-reach', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('renders nothing for a width in a bar without one', async () => {
    const commits = jest.fn()
    await render(
      <Profiler id="bar" onRender={commits}>
        <Screen trailing={null} />
      </Profiler>,
    )
    await run()
    commits.mockClear()

    await lay('app-bar-small', ROOM)
    await lay('app-bar-small', ROOM / 2)

    expect(commits).not.toHaveBeenCalled()
  })

  it('has a target of 48dp each way once it is its icon', async () => {
    await show()
    expect(button().props.hitSlop).toMatchObject({ left: 0, top: 4 })

    await scroll(HEAD)
    const spill = (TARGET - 40) / 2
    expect(button().props.hitSlop).toEqual({
      bottom: spill,
      left: spill,
      right: spill,
      top: spill,
    })
  })

  it('shows its name on a held press while it is its icon alone', async () => {
    await show()
    await fireEvent(button(), 'longPress')
    await run(1000)
    expect(tooltips()).toHaveLength(0)

    await scroll(HEAD)
    await fireEvent(button(), 'longPress')
    await run(1000)
    expect(tooltips()).toHaveLength(1)
  })

  it('takes its open tooltip away as its label comes back', async () => {
    await show()
    await scroll(HEAD)
    await run(1000)
    const closed = unheard()
    await fireEvent(button(), 'hoverIn')
    await run(1000)
    expect(tooltips()).toHaveLength(1)
    expect(unheard()).toBeGreaterThan(closed)

    await scroll(0)
    await run(1000)

    expect(tooltips()).toHaveLength(0)
    expect(unheard()).toBeLessThanOrEqual(closed)
  })

  it('shows its name though a tooltip around it is disabled', async () => {
    await show({
      trailing: (
        <Tooltip isDisabled label="Hint" purpose="hint">
          {ACTION}
        </Tooltip>
      ),
    })
    await scroll(HEAD)
    await fireEvent(button(), 'longPress')
    await run(1000)

    expect(tooltips()).toHaveLength(1)
  })

  it('leaves a tooltip of the call site’s own to open', async () => {
    await show({
      trailing: (
        <Tooltip label="Hint" purpose="hint" testID="own">
          {ACTION}
        </Tooltip>
      ),
    })
    await scroll(HEAD)
    await fireEvent(button(), 'longPress')
    await run(1000)

    expect(tooltips()).toHaveLength(0)
    expect(hidden('own')).toBeTruthy()
  })

  it.each<[string, ReactNode, Partial<AppBarProps>]>([
    [
      'it does not ask',
      <Button icon={PLUS} key="plain">
        Add item
      </Button>,
      {},
    ],
    [
      'it has no icon',
      <Button collapsesLabel key="bare">
        Add item
      </Button>,
      {},
    ],
    ['the bar has no page head', ACTION, { size: 'sm' }],
    [
      'it is unavailable',
      <Button
        collapsesLabel
        icon={PLUS}
        key="reasoned"
        unavailableReason="Needs a connection"
      >
        Add item
      </Button>,
      {},
    ],
    [
      'it is in a group',
      <ButtonGroup aria-label="Actions" key="group">
        {ACTION}
      </ButtonGroup>,
      {},
    ],
    [
      'a component around it styles it',
      <ButtonStylesContext key="styled" value={STYLES}>
        {ACTION}
      </ButtonStylesContext>,
      {},
    ],
  ])('keeps its label where %s', async (_name, trailing, props) => {
    await render(<Screen {...props} trailing={trailing} />)
    await scroll(HEAD)
    await run(1000)

    expect(
      screen.queryByTestId('button-label-box', { includeHiddenElements: true }),
    ).toBeNull()
    expect(screen.getByText('Add item')).toBeTruthy()
  })

  it('is any button outside a bar', async () => {
    await render(<View>{ACTION}</View>)
    const asked = screen.toJSON()
    await screen.rerender(
      <View>
        <Button icon={PLUS} testID="action">
          Add item
        </Button>
      </View>,
    )

    expect(JSON.stringify(asked)).toBe(JSON.stringify(screen.toJSON()))
  })

  it('changes at once with a bar told it is collapsed', async () => {
    const bar = <AppBar headline="Headline" size="lg" trailing={ACTION} />
    await render(bar)
    await lay('button-label-line', LINE)
    await run()
    expect(label().width).toBe(LINE)

    await screen.rerender(
      <AppBar collapsed headline="Headline" size="lg" trailing={ACTION} />,
    )
    await run()
    expect(label().width).toBe(0)
  })
})

function tooltips() {
  return screen.queryAllByText('Add item', { includeHiddenElements: true })
    .length > 1
    ? ['Add item']
    : []
}

// The views no screen reader reaches, a tooltip's own among them, with its words
// or without.
function unheard() {
  const root = screen.root
  return root === null
    ? 0
    : root.queryAll((inside) => inside.props['aria-hidden'] === true).length
}

function Words() {
  return <Text>Add item</Text>
}
