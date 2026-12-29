/* oxlint-disable eslint/no-await-in-loop -- a scroll is a run of events, each after the last */
import type { StyleProp, ViewStyle } from 'react-native'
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
import { Dimensions, I18nManager, Platform, StyleSheet } from 'react-native'
import Animated, { getAnimatedStyle } from 'react-native-reanimated'

import type { AppBarProps } from '.'
import type { Case } from '../../testing/app-bar'
import type { Travel } from './travel'

import { AppBar } from '.'
import { ArrowBackGlyph, PlusGlyph } from '../../glyphs'
import { useAppBarCollapse } from '../../hooks/useAppBarCollapse'
import { animatedKeysOf } from '../../testing/animated'
import { barOf, TARGET, WINDOW } from '../../testing/app-bar'
import { scopeFor } from '../../theme/scope'
import { Button } from '../button'
import { IconButton } from '../icon-button'
import { Link } from '../link'
import { placeAt, titleAt, travelBetween } from './travel'

// What a collapsing bar draws of a headline that travels, once it has been told
// where its two ends are. travel.test.ts says where that is; here a bar is told
// by layout events, since Jest lays nothing out.

let mockReducedMotion = false

// What a deprecated prop says, once for the process.
jest.mock('../../deprecation', () => ({
  warnDeprecated: jest.fn(),
  warnIgnored: jest.fn(),
  warnOnce: jest.fn(),
}))

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<typeof Reanimated>('react-native-reanimated'),
  __esModule: true,
  // A head that is told anew under a collapsed bar scrolls the page.
  scrollTo: jest.fn(),
  useReducedMotion: () => mockReducedMotion,
}))

const { colors, motion } = scopeFor('light', {}).theme

const BACK = (
  <IconButton aria-label="Back">
    <ArrowBackGlyph />
  </IconButton>
)
const ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} testID="action">
    Add item
  </Button>
)
const LINK = <Link href="/headline">Headline</Link>
const TWO = ['Headline', 'of two lines']
const TOO_LONG = ['A headline too']
const WIDE = 150
const LABEL_BOX = { height: 20, width: 60, x: 0, y: 0 }
const SEARCH = (
  <IconButton aria-label="Search">
    <ArrowBackGlyph />
  </IconButton>
)

const window = Dimensions.get('window')

// A headline where it is laid out.
const STAYS: Travel = {
  dock: 1,
  early: 1,
  isUnderLabels: false,
  later: 0,
  lift: 0,
  origin: { x: 0, y: 0 },
  patch: undefined,
  scale: { x: 1, y: 1 },
  shift: 0,
  small: undefined,
  subtitle: undefined,
  swap: { from: 1, to: 1 },
}

type ScreenProps = Partial<AppBarProps> & {
  readonly initialOffset?: number
  readonly onRender?: () => void
}

// Whether each view that only the travel reads tells the bar where it is, or
// where its text is. The headline's own text says how tall its first line is
// too, which the fade goes by, so it is left out.
function areAsked() {
  const said = [
    'app-bar-small-title',
    'app-bar-small-subtitle',
    'app-bar-large-subtitle',
  ].map((testID) => hidden(testID))
  const texts = said.flatMap((view) =>
    view.queryAll((one) => one.type === 'Text'),
  )
  const views = [
    hidden('app-bar-cover').parent,
    slotOf('Back'),
    slotOf('Search'),
    hidden('app-bar-headline'),
  ]
  return [...views, ...said, ...texts].map(
    (view) =>
      view?.props.onLayout !== undefined ||
      view?.props.onTextLayout !== undefined,
  )
}

// The offsets down to the end of the collapse and back up.
function downAndBack(head: number, step = 7): number[] {
  const down: number[] = []
  for (let at = 0; at < head; at += step) {
    down.push(at)
  }
  return [...down, head, ...down.reverse()]
}

// Which way across a soft edge its colour comes in.
function gradientOf(testID: string) {
  const [gradient] = hidden(testID).queryAll(
    (view) => view.type === 'RNSVGLinearGradient',
  )
  const { x1, x2 } = gradient.props
  return { x1: Number(x1), x2: Number(x2) }
}

// What the headline is drawn by.
function headline() {
  const { opacity, transform } = getAnimatedStyle(hidden('app-bar-headline'))
  return { opacity: Number(opacity), transform }
}

function hidden(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

async function lay(view: null | TestInstance, box: object | undefined) {
  if (view !== null && box !== undefined) {
    await fireEvent(view, 'layout', { nativeEvent: { layout: box } })
  }
}

// Tells the bar on the screen where a case's ends were drawn.
async function layOut(of: Case = {}) {
  const { boxes, given, texts } = barOf(of)
  await lay(hidden('app-bar-head'), {
    height: given.head,
    width: WINDOW,
    x: 0,
    y: 56,
  })
  await lay(hidden('app-bar-small'), boxes.small)
  await lay(hidden('app-bar-large-words'), boxes.lines)
  await write('app-bar-headline', texts.large)
  if (of.labels === true) {
    await lay(hidden('button-label-line'), LABEL_BOX)
    await lay(hidden('app-bar-backing').parent, boxes.trailing)
  }
  // The web says nothing of where it draws a text, and is asked for no more.
  if (Platform.OS !== 'web') {
    await lay(hidden('app-bar-cover').parent, boxes.row)
    await lay(slotOf('Back'), boxes.leading)
    await lay(slotOf('Search'), boxes.trailing)
    await lay(hidden('app-bar-small-title'), boxes.smallTitle)
    await lay(hidden('app-bar-headline'), boxes.headline)
    await write('app-bar-small-title', texts.smallLines)
  }
  // A bar whose headline stays draws no copy.
  if (measures()) {
    await lay(hidden('app-bar-copy').parent?.parent ?? null, boxes.probe)
    await write('app-bar-copy', texts.copy)
  }
  if (boxes.subtitle !== undefined) {
    await lay(hidden('app-bar-small-subtitle'), boxes.smallSubtitle)
    await lay(hidden('app-bar-large-subtitle'), boxes.subtitle)
    await write('app-bar-small-subtitle', texts.smallSubtitleLines)
    await write('app-bar-large-subtitle', texts.subtitleLines)
  }
  await run()
}

// Whether the bar draws the copy it measures.
function measures() {
  return (
    screen.queryByTestId('app-bar-copy', { includeHiddenElements: true }) !==
    null
  )
}

function nothing() {
  // Counts no render.
}

function opacityOf(testID: string) {
  return Number(getAnimatedStyle(hidden(testID)).opacity)
}

async function run(ms = 0) {
  await act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function Screen({ initialOffset, onRender = nothing, ...props }: ScreenProps) {
  const { bar, scrollView } = useAppBarCollapse({ initialOffset })

  return (
    <>
      <Profiler id="bar" onRender={onRender}>
        <AppBar
          headline="Headline"
          leading={BACK}
          size="lg"
          {...props}
          {...bar}
        />
      </Profiler>
      <Animated.ScrollView {...scrollView} testID="scroller" />
    </>
  )
}

async function scroll(offset: number) {
  await fireEvent.scroll(screen.getByTestId('scroller'), {
    nativeEvent: {
      contentInset: { bottom: 0, left: 0, right: 0, top: 0 },
      contentOffset: { x: 0, y: offset },
      contentSize: { height: 2000, width: WINDOW },
      layoutMeasurement: { height: 600, width: WINDOW },
      zoomScale: 1,
    },
  })
  await run()
}

// The bar on the screen, with its ends told, and the way its headline goes.
async function show(of: Case = {}, props: ScreenProps = {}) {
  const lines = of.lines ?? ['Headline']
  const drawn = { trailing: 0, ...of }
  await render(
    <Screen
      headline={lines.join(' ')}
      size={of.size ?? 'lg'}
      subtitle={of.subtitle === true ? 'Supporting line' : undefined}
      trailing={
        of.labels === true ? ACTION : drawn.trailing > 0 ? SEARCH : undefined
      }
      {...props}
    />,
  )
  await run()
  await layOut(drawn)
  return wayOf(drawn)
}

function slotOf(name: string) {
  return screen.queryByRole('button', { name })?.parent ?? null
}
// From where to where a view is drawn across what holds it, as React Native
// places it: in an app that swaps them, `left` is read as the start and `right`
// as the end.
function spanOf(
  view: string | TestInstance,
  across: number,
  isMirrored: boolean,
  swaps: boolean,
): number[] {
  if (typeof view === 'string') {
    throw new TypeError('expected a view')
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a view's own
  const style = view.props.style as StyleProp<ViewStyle>
  const { left, start, width } = StyleSheet.flatten(style) ?? {}
  const along = Number(start ?? left)
  const isFromEnd = isMirrored && (start !== undefined || swaps)
  const from = isFromEnd ? across - along - Number(width) : along
  return [from, from + Number(width)]
}

function styleOf(testID: string): ViewStyle {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a view's own
  const style = hidden(testID).props.style as StyleProp<ViewStyle>
  return StyleSheet.flatten(style) ?? {}
}

// What the views that hold the headlines do with a touch.
function touches() {
  return ['app-bar-large', 'app-bar-large-words', 'app-bar-small'].map(
    (testID): unknown => hidden(testID).props.pointerEvents,
  )
}

function wayOf(of: Case) {
  const { ends, given } = barOf(of)
  const travel = travelBetween(ends, given)
  if (travel === undefined) {
    throw new TypeError('expected the headline to travel')
  }
  return { head: given.head, travel }
}

async function write(testID: string, lines: unknown) {
  const view = hidden(testID)
  const text =
    view.type === 'Text'
      ? view
      : view.queryAll((one) => one.type === 'Text').at(0)
  if (text === undefined) {
    throw new TypeError('expected a text')
  }
  await fireEvent(text, 'textLayout', { nativeEvent: { lines } })
}

beforeEach(() => {
  jest.useFakeTimers()
  mockReducedMotion = false
  Dimensions.set({ window: { ...window, fontScale: 1 } })
})
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
  Dimensions.set({ window })
})

// Today's fade: the headline stays in the page head, and the two add to one.
async function expectFade(head: number) {
  const shown: number[] = []
  for (const at of downAndBack(head)) {
    await scroll(at)
    shown.push(opacityOf('app-bar-small'))
    expect(
      opacityOf('app-bar-small') + opacityOf('app-bar-large-words'),
    ).toBeCloseTo(1)
    expect(headline()).toEqual({ opacity: 1, transform: placeAt(STAYS, 0, 0) })
    expect(opacityOf('app-bar-small-title')).toBe(1)
    expect(opacityOf('app-bar-cover')).toBe(1)
  }
  expect(shown).toContain(1)
  expect(shown).toContain(0)
  expect(shown.some((one) => one > 0 && one < 1)).toBe(true)
}

describe('a collapsing bar whose headline travels', () => {
  it.each([
    ['one line', {}],
    ['md', { size: 'md' }],
    ['two lines', { lines: TWO }],
    ['a subtitle', { subtitle: true }],
    ['words past the room', { lines: TOO_LONG, trailing: WIDE }],
    ['right to left', { isMirrored: true }],
  ] satisfies [string, Case][])(
    'draws it from the offset alone, down and back, with %s',
    async (_name, of) => {
      const { head, travel } = await show(of)

      for (const at of downAndBack(head)) {
        await scroll(at)
        const title = titleAt(travel, at, 1)
        expect(headline()).toEqual({
          opacity: 1 - title,
          transform: placeAt(travel, at, 0),
        })
        expect(opacityOf('app-bar-small-title')).toBe(title)
        // What the two sit in is whole, and says nothing of its own.
        expect(opacityOf('app-bar-small')).toBe(1)
        expect(opacityOf('app-bar-large-words')).toBe(1)
      }
    },
  )

  it('draws one title at every offset, never both and never none', async () => {
    const { head } = await show()
    const seen: number[] = []

    for (let at = 0; at <= head; at += 1) {
      await scroll(at)
      seen.push(headline().opacity)
      expect(headline().opacity + opacityOf('app-bar-small-title')).toBe(1)
    }

    expect(new Set(seen)).toEqual(new Set([0, 1]))
  })

  it('is as it was laid out at the top of the page', async () => {
    await show({ lines: TOO_LONG, subtitle: true, trailing: WIDE })

    expect(headline()).toEqual({ opacity: 1, transform: placeAt(STAYS, 0, 0) })
    expect(opacityOf('app-bar-large-subtitle')).toBe(1)
    expect(opacityOf('app-bar-small-subtitle')).toBe(0)
    expect(opacityOf('app-bar-soft-edge')).toBe(0)
  })

  // `placeAt` counts from its corner, and the words around it leave under the
  // row's `paper` while it stays over that.
  it('moves from its corner, over what the other words leave under', async () => {
    const of = { subtitle: true }
    await show(of)
    const { lines, row } = barOf(of).boxes
    const cover = styleOf('app-bar-cover-within')
    const drawn = styleOf('app-bar-headline')

    expect(drawn.transformOrigin).toBe('top left')
    expect(drawn.zIndex).toBeGreaterThan(Number(cover.zIndex))
    // From the top of the row, which is as far over the lines.
    expect(cover.top).toBe(-(lines?.y ?? 0) - (row?.height ?? 0))
    expect(cover.height).toBe(row?.height)
  })

  it('is measured by a copy that grows as the title does', async () => {
    await show()
    const title = within(hidden('app-bar-small-title')).getByText('Headline', {
      includeHiddenElements: true,
    })

    expect(title.props.maxFontSizeMultiplier).toBe(1.4)
    expect(hidden('app-bar-copy').props.maxFontSizeMultiplier).toBe(1.4)
  })

  // Each end's letter spacing grows with the text size, and adds up over a line.
  it('takes a long line for the same words at both ends', async () => {
    Dimensions.set({ window: { ...window, fontScale: 0.7 } })
    const { travel } = await show(
      {
        leading: false,
        lines: ['Headline of one long li'],
        size: 'md',
        text: { large: 0.7, small: 0.7 },
      },
      { leading: undefined },
    )

    await scroll(travel.dock - 0.01)
    expect(opacityOf('app-bar-small-title')).toBe(0)
    await scroll(travel.dock)
    expect(opacityOf('app-bar-small-title')).toBe(1)
  })

  it('has the kicker leave as it goes under the row, before the title', async () => {
    const of = { kicker: true }
    const { travel } = await show(of, { kicker: 'Kicker' })
    await lay(hidden('app-bar-kicker'), {
      height: 16,
      width: WINDOW,
      x: 0,
      y: 8,
    })
    await run()

    expect(travel.dock).toBeGreaterThan(30)
    await scroll(30)
    expect(
      screen.queryByText('Kicker', { includeHiddenElements: true }),
    ).toBeNull()
    expect(headline().opacity).toBe(1)
  })

  it('holds past either end of the page', async () => {
    const { head, travel } = await show()

    await scroll(-60)
    expect(headline().transform).toEqual(placeAt(travel, 0, 0))
    await scroll(head + 500)
    expect(headline()).toEqual({
      opacity: 0,
      transform: placeAt(travel, head, 0),
    })
  })

  it('writes transforms and opacities alone', async () => {
    await show({ lines: TOO_LONG, subtitle: true, trailing: WIDE })

    for (const testID of [
      'app-bar-cover',
      'app-bar-cover-within',
      'app-bar-headline',
      'app-bar-large-subtitle',
      'app-bar-small-subtitle',
      'app-bar-small-title',
      'app-bar-soft-edge',
    ]) {
      const keys = animatedKeysOf(hidden(testID))
      expect(keys.length).toBeGreaterThan(0)
      expect(['opacity', 'transform']).toEqual(expect.arrayContaining(keys))
    }
  })

  // A consumer's tests tell the bar's animated views from their own by it.
  it('names every view it moves with its own prefix', async () => {
    await show({ subtitle: true })
    const unnamed: unknown[] = []

    for (const text of screen.getAllByText(/Headline|Supporting line/u, {
      includeHiddenElements: true,
    })) {
      for (let view = text.parent; view !== null; view = view.parent) {
        const { testID } = view.props
        if (
          animatedKeysOf(view).length > 0 &&
          !String(testID).startsWith('app-bar-')
        ) {
          unnamed.push(testID)
        }
      }
    }

    expect(unnamed).toEqual([])
  })

  it('renders only as the heading changes hands', async () => {
    const onRender = jest.fn()
    const { head, travel } = await show({}, { onRender })
    onRender.mockClear()

    for (let at = 0; at < travel.dock; at += 2) {
      await scroll(at)
    }
    expect(onRender).not.toHaveBeenCalled()

    await scroll(travel.dock + 0.5)
    const handed = onRender.mock.calls.length
    expect(handed).toBeGreaterThan(0)
    await scroll(head)
    expect(onRender).toHaveBeenCalledTimes(handed)
  })

  it('leaves the words around it under the row, which has no paper then', async () => {
    const { head } = await show({ subtitle: true })

    for (const at of [0, 30, head]) {
      await scroll(at)
      expect(opacityOf('app-bar-cover')).toBe(0)
      expect(getAnimatedStyle(hidden('app-bar-cover-within'))).toMatchObject({
        backgroundColor: colors.paper,
        height: 56,
        opacity: 1,
        // The words slide by as much the other way.
        transform: [{ translateY: at }],
      })
    }
  })

  it('hands the subtitle over where the travel says', async () => {
    const { head, travel } = await show({ subtitle: true })

    expect(travel.small).toBeDefined()
    await scroll(travel.small?.from ?? 0)
    expect(opacityOf('app-bar-small-subtitle')).toBe(0)
    await scroll(travel.dock)
    expect(opacityOf('app-bar-small-subtitle')).toBe(1)
    await scroll(head)
    expect(opacityOf('app-bar-small-subtitle')).toBe(1)
    expect(opacityOf('app-bar-large-subtitle')).toBe(0)
  })

  it('has its soft edge whole once it is small', async () => {
    const of = { lines: TOO_LONG, trailing: WIDE }
    const { travel } = await show(of)

    await scroll(travel.early / 2)
    expect(opacityOf('app-bar-soft-edge')).toBeCloseTo(0.5)
    await scroll(travel.early)
    expect(opacityOf('app-bar-soft-edge')).toBe(1)
  })

  // An app that runs right to left swaps `left` and `right`, unless it says not
  // to, and a bar in a view set that way swaps nothing.
  it.each([
    ['left to right', false, false],
    ['in a view set right to left', true, false],
    ['in an app that runs right to left', true, true],
  ])('has its soft edge past the room %s', async (_name, isMirrored, swaps) => {
    jest.replaceProperty(I18nManager, 'isRTL', swaps)
    jest.replaceProperty(I18nManager, 'doLeftAndRightSwapInRTL', swaps)
    const of = { isMirrored, lines: TOO_LONG, trailing: WIDE }
    const { travel } = await show(of)
    const { lines, small } = barOf(of).boxes
    if (lines === undefined || small === undefined) {
      throw new TypeError('expected both ends to be laid out')
    }

    const [{ translateX }, , { scaleX }] = placeAt(travel, travel.early, 0)
    const [soft, solid] = hidden('app-bar-soft-edge').children.map((view) =>
      spanOf(view, lines.width, isMirrored, swaps).map(
        (x) => lines.x + translateX + x * scaleX,
      ),
    )
    // The soft part ends where the room does, and the whole one goes on from
    // there, but for a hair under it, to the end of the bar.
    const end = isMirrored ? small.x : small.x + small.width
    const [near, far] = isMirrored ? [1, 0] : [0, 1]
    expect(soft[far]).toBeCloseTo(end)
    expect(solid[near]).toBeCloseTo(end + (isMirrored ? 1 : -1) * scaleX)
    expect(solid[far]).toBeCloseTo(isMirrored ? 0 : WINDOW)
    // Clear where the words come from, and the bar's colour where they go.
    expect(gradientOf('app-bar-soft-edge')).toEqual(
      isMirrored ? { x1: 1, x2: 0 } : { x1: 0, x2: 1 },
    )
  })

  it('fades with its soft edge as one, where it has one', async () => {
    await show({ lines: TOO_LONG, trailing: WIDE })

    expect(
      hidden('app-bar-headline').props.needsOffscreenAlphaCompositing,
    ).toBe(true)
  })

  it('has no soft edge over words that fit', async () => {
    await show()

    expect(
      screen.queryByTestId('app-bar-soft-edge', {
        includeHiddenElements: true,
      }),
    ).toBeNull()
  })

  it('is one heading of one name, the one that is drawn', async () => {
    const { head, travel } = await show()

    for (const at of downAndBack(head, 5)) {
      await scroll(at)
      const [heading, ...others] = screen.getAllByRole('heading')
      expect(others).toEqual([])
      expect(heading).toHaveTextContent('Headline')
      const holder = at >= travel.dock ? 'app-bar-small' : 'app-bar-headline'
      expect(within(hidden(holder)).getByRole('heading')).toBe(heading)
    }
  })

  it('opens where it would have been scrolled to', async () => {
    const { travel } = await show({}, { initialOffset: 40 })

    expect(headline()).toEqual({
      opacity: 1,
      transform: placeAt(travel, 40, 0),
    })
  })

  it('fades to an end once it is scrolled before it is told its ends', async () => {
    await render(<Screen initialOffset={40} />)
    await run()
    await scroll(45)
    await scroll(40)
    await layOut({ trailing: 0 })
    const { travel } = wayOf({ trailing: 0 })

    expect(headline().transform).toEqual(placeAt(STAYS, 0, 0))
    await scroll(0)
    await scroll(40)
    expect(headline().transform).toEqual(placeAt(travel, 40, 0))
  })

  it('opens docked on a screen that opens scrolled', async () => {
    const { head, travel } = await show({}, { initialOffset: 400 })

    expect(headline()).toEqual({
      opacity: 0,
      transform: placeAt(travel, head, 0),
    })
    expect(opacityOf('app-bar-small-title')).toBe(1)
    await scroll(40)
    expect(headline()).toEqual({
      opacity: 1,
      transform: placeAt(travel, 40, 0),
    })
  })

  it('takes a press on a link in the headline where it is drawn', async () => {
    const { head } = await show({}, { headline: LINK })

    expect(touches()).toEqual(['box-none', 'box-none', 'none'])
    expect(screen.getAllByRole('link')).toHaveLength(1)
    await scroll(head)
    expect(touches()).toEqual(['none', 'box-none', 'box-none'])
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})

describe('what changes under a headline on its way', () => {
  it('is measured anew where it is', async () => {
    await show()
    await scroll(40)
    await layOut({ size: 'lg', text: { large: 1.3, small: 1.3 }, trailing: 0 })
    const { travel } = wayOf({ text: { large: 1.3, small: 1.3 }, trailing: 0 })

    expect(headline()).toEqual({
      opacity: 1,
      transform: placeAt(travel, 40, 0),
    })
  })

  it('goes back to the fade only at an end', async () => {
    const { head, travel } = await show({ subtitle: true })
    await scroll(40)
    const before = headline()

    await write('app-bar-headline', [])
    await run()
    expect(headline()).toEqual(before)
    await scroll(50)
    expect(headline().transform).toEqual(placeAt(travel, 50, 0))

    await scroll(0)
    await expectFade(head)
  })

  it('takes a headline of more lines up at an end', async () => {
    await show()
    await scroll(200)
    await layOut({ lines: TWO, trailing: 0 })
    const { travel } = wayOf({ lines: TWO, trailing: 0 })

    await scroll(60)
    expect(headline().transform).toEqual(placeAt(travel, 60, 0))
  })
})

describe('a button that gives up its label beside it', () => {
  // As in a fling that docks the headline before the label has gone.
  it.each([
    ['left to right', false],
    ['right to left', true],
  ])(
    'has a soft edge before its paper over words that go under, %s',
    async (_name, isMirrored) => {
      const lines = ['A headline of a length']
      await show({ isMirrored, labels: true, lines, trailing: 100 })

      const [soft, solid] = hidden('app-bar-backing').children.map((view) =>
        spanOf(view, 0, false, false),
      )
      // Clear from 24dp before the gap at the slot, and whole over the gap.
      expect(soft).toEqual([-28, -4])
      expect(solid).toEqual([-5, 0])
      expect(gradientOf('app-bar-backing')).toEqual(
        isMirrored ? { x1: 1, x2: 0 } : { x1: 0, x2: 1 },
      )
    },
  )

  it('has no paper under it at the top of the page', async () => {
    await show({ labels: true, trailing: 100 })

    expect(opacityOf('app-bar-backing')).toBe(0)
    await scroll(20)
    expect(opacityOf('app-bar-backing')).toBe(1)
  })

  it('has none over words that end before it', async () => {
    await show({ labels: true, trailing: 100 })

    // By their number: a failure that held the views themselves could not be told
    // by a Jest worker, since they hold one another.
    expect(hidden('app-bar-backing').children).toHaveLength(0)
  })

  it('has the top bar’s subtitle wait for the label too', async () => {
    const { head } = await show({ labels: true, subtitle: true, trailing: 100 })
    await scroll(head)

    expect(opacityOf('app-bar-small-subtitle')).toBe(0)
    await run(1000)
    expect(opacityOf('app-bar-small-subtitle')).toBe(1)
  })

  // The travel with the label's own time in it: the headline stands in the
  // title's place until the label has gone and the two can change.
  it('leaves the title’s place neither empty nor under the label', async () => {
    const { head, travel } = await show({ labels: true, trailing: 100 })
    await scroll(head)

    const frames: { backing: number; label: number; title: number }[] = []
    for (let frame = 0; frame < 40; frame += 1) {
      const title = opacityOf('app-bar-small-title')
      frames.push({
        backing: opacityOf('app-bar-backing'),
        label: Number(getAnimatedStyle(hidden('button-label-box')).width),
        title,
      })
      expect(headline()).toEqual({
        opacity: 1 - title,
        transform: placeAt(travel, head, 0),
      })
      await run(16)
    }
    const under = frames.filter(({ label }) => label > 0)
    const titles = frames.map(({ title }) => title)

    expect(under.length).toBeGreaterThan(5)
    // The label is over the headline, on paper of its own.
    expect(
      under.filter(({ backing, title }) => title > 0 || backing < 1),
    ).toEqual([])
    // In a step, so the letters keep their weight.
    expect(new Set(titles)).toEqual(new Set([0, 1]))
    expect(titles.indexOf(1) * 16).toBeGreaterThan(motion.durationMedium1)
    expect(opacityOf('app-bar-backing')).toBe(0)
  })

  it('has a headline of several lines stand in by its first', async () => {
    const { head, travel } = await show({
      labels: true,
      lines: TWO,
      trailing: 100,
    })

    expect(headline().transform).toEqual(placeAt(travel, 0, 0))
    await scroll(head)
    expect(headline()).toEqual({
      opacity: 1,
      transform: placeAt(travel, head, travel.later),
    })
    const inner = hidden('app-bar-headline').children.at(0)
    if (inner === undefined || typeof inner === 'string') {
      throw new TypeError('expected the headline’s own view')
    }
    expect(getAnimatedStyle(inner).transform).toEqual([
      { translateY: travel.later },
    ])
    await run(1000)
    expect(headline().opacity).toBe(0)
  })

  it('has its label back only once the title has gone', async () => {
    const { head } = await show({ labels: true, trailing: 100 })
    await scroll(head)
    await run(1000)

    for (let at = head; at >= 0; at -= 2) {
      await scroll(at)
      const title = opacityOf('app-bar-small-title')
      expect(title + headline().opacity).toBe(1)
      expect(
        Number(getAnimatedStyle(hidden('button-label-box')).width) > 0 &&
          title > 0,
      ).toBe(false)
      await run(16)
    }
  })
})

describe('a bar that keeps the fade', () => {
  // oxlint-disable-next-line jest/expect-expect -- `expectFade` does
  it('does until it knows where its two ends are', async () => {
    await render(<Screen />)
    await run()

    await expectFade(84)
  })

  // oxlint-disable-next-line jest/expect-expect -- `expectFade` does
  it.each<[string, Case, ScreenProps]>([
    ['words of its own collapsed', {}, { collapsedHeadline: 'Shorter' }],
    // oxlint-disable-next-line typescript/no-deprecated -- it still works
    ['its text centred', {}, { align: 'center' }],
    [
      'words past the room of a sheer bar',
      { lines: TOO_LONG, trailing: WIDE },
      { style: { backgroundColor: 'rgba(255, 255, 255, 0.5)' } },
    ],
  ])('does with %s', async (_name, of, props) => {
    const { head } = await show(of, props)

    await expectFade(head)
  })

  it('does on a sheer bar with a label for its words to go under', async () => {
    const { head } = await show(
      { labels: true, trailing: 100 },
      { style: { backgroundColor: 'rgba(255, 255, 255, 0.5)' } },
    )

    for (const at of downAndBack(head)) {
      await scroll(at)
      expect(headline().transform).toEqual(placeAt(STAYS, 0, 0))
    }
  })

  // oxlint-disable-next-line jest/expect-expect -- `expectFade` does
  it('does until it knows where its trailing slot is', async () => {
    const { head } = await show({}, { trailing: SEARCH })

    await expectFade(head)
  })

  // React Native says where a text and a view are drawn once, and nothing again
  // where that is the same, so a bar has to have heard of them by then.
  it('does with a shorter headline, and travels once that is gone', async () => {
    const of = { subtitle: true, trailing: 0 }
    const { head, travel } = await show(of, { collapsedHeadline: 'Shorter' })
    await expectFade(head)
    await scroll(0)

    await screen.rerender(<Screen subtitle="Supporting line" />)
    const { boxes, texts } = barOf(of)
    // What is drawn anew alone, and the title, which says other words.
    await lay(hidden('app-bar-copy').parent?.parent ?? null, boxes.probe)
    await write('app-bar-copy', texts.copy)
    await write('app-bar-small-title', texts.smallLines)
    await run()

    await scroll(40)
    expect(headline().transform).toEqual(placeAt(travel, 40, 0))
  })

  it('does under reduced motion, and travels once it is off', async () => {
    mockReducedMotion = true
    const { head, travel } = await show()

    await expectFade(head)

    mockReducedMotion = false
    await screen.rerender(<Screen size="lg" />)
    await run()
    await scroll(40)
    expect(headline().transform).toEqual(placeAt(travel, 40, 0))
  })

  it('does on the web, which says nothing of a text’s lines', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const { head } = await show()

    expect(measures()).toBe(false)
    for (const at of downAndBack(head)) {
      await scroll(at)
      expect(
        opacityOf('app-bar-small') + opacityOf('app-bar-large-words'),
      ).toBeCloseTo(1)
    }
    // Nor does it draw anything for the travel, or move what holds the titles.
    for (const testID of [
      'app-bar-headline',
      'app-bar-headline-lines',
      'app-bar-small-title',
    ]) {
      expect(animatedKeysOf(hidden(testID))).toEqual([])
    }
    expect(
      screen.queryByTestId('app-bar-cover-within', {
        includeHiddenElements: true,
      }),
    ).toBeNull()
  })

  it('asks nothing of where its two ends are on the web', async () => {
    const of = { subtitle: true, trailing: TARGET }

    await show(of)
    expect(areAsked()).not.toContain(false)
    await screen.unmount()

    jest.replaceProperty(Platform, 'OS', 'web')
    await show(of)
    expect(areAsked()).not.toContain(true)
  })

  // React Native Web gives the children of a `box-none` view their touches back,
  // whatever is around it.
  it('leaves words alone to the page beneath, at both ends, on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const { head } = await show({ subtitle: true })
    const views = [
      'app-bar-headline',
      'app-bar-headline-lines',
      'app-bar-large-subtitle',
      'app-bar-small-title',
      'app-bar-small-subtitle',
    ]

    for (const at of [0, head]) {
      await scroll(at)
      expect(
        views.map((testID): unknown => hidden(testID).props.pointerEvents),
      ).toEqual(views.map(() => 'none'))
    }
  })

  it('has no head to travel from when it is small', async () => {
    await render(<Screen size="sm" />)
    await run()

    expect(measures()).toBe(false)
    expect(opacityOf('app-bar-small')).toBe(1)
    expect(opacityOf('app-bar-small-title')).toBe(1)
  })
})
