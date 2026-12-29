/* oxlint-disable eslint/no-await-in-loop -- a drag is a run of scrolls, each after the last */
import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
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
import { createRef } from 'react'
import { Dimensions, Platform, StyleSheet, Text, View } from 'react-native'
import Animated, { Easing, getAnimatedStyle } from 'react-native-reanimated'

import type { AppBarProps } from '../components/app-bar'

import { AppBar } from '../components/app-bar'
import { IconButton } from '../components/icon-button'
import { Link } from '../components/link'
import { ArrowBackGlyph } from '../glyphs'
import { scopeFor } from '../theme/scope'
import { useAppBarCollapse } from './useAppBarCollapse'

// Reanimated scrolls nothing under Jest, so what it is asked to is kept.
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<typeof Reanimated>('react-native-reanimated'),
  __esModule: true,
  scrollTo: (_ref: unknown, _x: number, y: number) => {
    mockScrollTo(y)
  },
  useReducedMotion: () => mockReducedMotion,
}))

const { colors, motion, spacing, typography } = scopeFor('light', {}).theme

// A large bar's page head: 140dp less the 56dp top bar.
const HEAD = 84
// The view that scrolls, which is as tall whatever the bar does, in dp.
const VIEWPORT = 600
const LONG = 2000
// How long a page that got shorter waits for its room, and a frame, in ms.
const ROOM_WAIT = 500
const FRAME = 16

// Where a large headline hands over to the small one: from a quarter to 65%
// of its line under the top bar, the line starting 8dp below it, and as tall
// as the device's text size makes it, which is twice its own under Jest.
const LINE = typography.tDisplayLineHeight * Dimensions.get('window').fontScale
const FROM = spacing.kansoSm + 0.25 * LINE
const TO = spacing.kansoSm + 0.65 * LINE

// Slots that hold something to press.
const BACK = (
  <IconButton aria-label="Back">
    <ArrowBackGlyph />
  </IconButton>
)
const LINK = <Link href="/headline">Headline</Link>

// Where the scroll view stands, which a `scrollTo` moves as a device does.
let at = 0
const scrollTo = jest.fn((y: number) => {
  at = y
})
let mockReducedMotion = false
let mockScrollTo = scrollTo
let content = LONG

// How much of the bar's height the scroll has taken.
function collapsed() {
  const { transform } = getAnimatedStyle(screen.getByTestId('app-bar-paper'))
  const first: unknown = Array.isArray(transform) ? transform[0] : undefined
  if (
    typeof first !== 'object' ||
    first === null ||
    !('translateY' in first) ||
    typeof first.translateY !== 'number'
  ) {
    throw new TypeError('expected the paper to be moved')
  }
  return -first.translateY
}

async function drag(...offsets: number[]) {
  await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
  for (const offset of offsets) {
    await scroll(offset)
  }
  await fireEvent(scroller(), 'scrollEndDrag', eventAt(at))
}

function Drawn({ children }: { readonly children: string }) {
  return <Text>{children}</Text>
}

// The large headline's lines, laid out as `lines`.
async function draws(...lines: string[]) {
  await fireEvent(
    within(hidden('app-bar-large-words')).getByRole('heading', {
      includeHiddenElements: true,
    }),
    'textLayout',
    { nativeEvent: { lines: lines.map((text) => ({ height: 52, text })) } },
  )
}

function eventAt(offset: number) {
  return {
    nativeEvent: {
      contentInset: { bottom: 0, left: 0, right: 0, top: 0 },
      contentOffset: { x: 0, y: offset },
      contentSize: { height: content, width: 400 },
      layoutMeasurement: { height: VIEWPORT, width: 400 },
      zoomScale: 1,
    },
  }
}

function Figure() {
  return <Text>$1,245.32</Text>
}

// The room between the slots, and the shorter headline's width at its own size.
async function fit(room: number, words: number) {
  await layWidth('app-bar-measure', words)
  await layWidth('app-bar-small', room)
}

function hidden(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

function kickerStyle() {
  return styleOf(hidden('app-bar-kicker').props.style)
}

async function layHead(height: number) {
  await fireEvent(hidden('app-bar-head'), 'layout', {
    nativeEvent: { layout: { height, width: 400, x: 0, y: 56 } },
  })
  await run()
}

async function layKicker(height: number) {
  await fireEvent(hidden('app-bar-kicker'), 'layout', {
    nativeEvent: { layout: { height, width: 400, x: 0, y: spacing.kansoSm } },
  })
  await run()
}

async function layWidth(testID: string, width: number) {
  await fireEvent(hidden(testID), 'layout', {
    nativeEvent: { layout: { height: 28, width, x: 0, y: 0 } },
  })
}

// The most the device's text size grows each text in a view.
function limitsOf(testID: string) {
  return hidden(testID)
    .queryAll((view) => view.type === 'Text')
    .map((text): unknown => text.props.maxFontSizeMultiplier)
}

// How many lines each text in a view is held to.
function linesOf(testID: string) {
  return hidden(testID)
    .queryAll((view) => view.type === 'Text')
    .map((text): unknown => text.props.numberOfLines)
}

// Has every host view say it is `size` tall, or wide, as it is committed,
// which Jest's say nothing of, until the function handed back is called.
async function measuring(
  size: number,
  edge: 'offsetHeight' | 'offsetWidth' = 'offsetHeight',
) {
  const view = createRef<ComponentRef<typeof View>>()
  const text = createRef<ComponentRef<typeof Text>>()
  const { unmount } = await render(
    <View ref={view}>
      <Text ref={text} />
    </View>,
  )
  const prototypes = new Set(
    [view.current, text.current].map((host): unknown =>
      Object.getPrototypeOf(host),
    ),
  )
  await unmount()
  const restores = [...prototypes].map((prototype) => {
    if (typeof prototype !== 'object' || prototype === null) {
      throw new TypeError('expected a host view')
    }
    const had = Object.getOwnPropertyDescriptor(prototype, edge)
    Object.defineProperty(prototype, edge, {
      configurable: true,
      get: () => size,
    })
    return () => {
      if (had === undefined) {
        Reflect.deleteProperty(prototype, edge)
      } else {
        Object.defineProperty(prototype, edge, had)
      }
    }
  })
  return () => {
    for (const restore of restores) {
      restore()
    }
  }
}

function opacityOf(testID: string) {
  return Number(getAnimatedStyle(hidden(testID)).opacity)
}

function paddingFor({ bottom, top }: { bottom: number; top: number }) {
  return { paddingBottom: bottom, paddingTop: top }
}

function paddingOf(edge: 'paddingBottom' | 'paddingTop') {
  return styleOf(scroller().props.contentContainerStyle)[edge]
}

function paperClip() {
  const clip = screen.getByTestId('app-bar-paper').parent
  if (clip === null) {
    throw new TypeError('expected the paper to be clipped')
  }
  return clip
}

// The row's safe area, around the row alone.
function provider(): TestInstance {
  const found = screen
    .getByTestId('bar')
    .queryAll((inside) => inside.type === 'RNCSafeAreaProvider')
    .at(0)
  if (found === undefined) {
    throw new TypeError('expected a safe area')
  }
  return found
}

// The type of the row's lines, without the copy that is measured.
function rowType() {
  return hidden('app-bar-small')
    .queryAll((view) => view.type === 'Text')
    .filter((text) => text.props.testID !== 'app-bar-measure')
    .map((text) => typeOf(text))
}

async function run(ms = 0) {
  await act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function Screen({
  barKey,
  initialOffset,
  ...props
}: Partial<AppBarProps> & {
  readonly barKey?: string
  readonly initialOffset?: number
}) {
  const { bar, contentInset, scrollView } = useAppBarCollapse({ initialOffset })

  return (
    <>
      <AppBar
        headline="Headline"
        key={barKey}
        size="lg"
        testID="bar"
        {...props}
        {...bar}
      />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={paddingFor(contentInset)}
        testID="scroller"
      >
        <Text>Supporting line</Text>
      </Animated.ScrollView>
    </>
  )
}

async function scroll(offset: number) {
  at = offset
  await fireEvent.scroll(scroller(), eventAt(offset))
  await run()
}

function scroller(): TestInstance {
  return screen.getByTestId('scroller')
}

// How far down a view is drawn from where it is laid out.
function shiftOf(testID: string) {
  const { transform } = getAnimatedStyle(hidden(testID))
  return transform
}

// The screen laid out, over content `height` tall before the bar's room.
async function show(
  props: Parameters<typeof Screen>[0] = {},
  height = LONG - HEAD,
) {
  content = height + HEAD
  await render(<Screen {...props} />)
  await run()
  if (props.size !== 'sm') {
    await layHead(HEAD)
  }
  await fireEvent(scroller(), 'layout', {
    nativeEvent: { layout: { height: VIEWPORT, width: 400, x: 0, y: 0 } },
  })
  await fireEvent(scroller(), 'contentSizeChange', 400, content)
  await run()
}

function styleOf(style: unknown): ViewStyle {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a rendered view's props are untyped
  return StyleSheet.flatten([style as StyleProp<ViewStyle>]) ?? {}
}

// A view with nothing said takes every touch in its box.
function touchesOf(view: TestInstance) {
  const said: unknown = view.props.pointerEvents
  return said ?? styleOf(view.props.style).pointerEvents ?? 'auto'
}

function typeOf(text: TestInstance): TextStyle {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a rendered text's props are untyped
  return StyleSheet.flatten([text.props.style as StyleProp<TextStyle>]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
  at = 0
  mockReducedMotion = false
  mockScrollTo = scrollTo
  scrollTo.mockClear()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('useAppBarCollapse', () => {
  describe('the bar', () => {
    it.each([
      [-40, 0],
      [0, 0],
      [1, 1],
      [30, 30],
      [HEAD - 1, HEAD - 1],
      [HEAD, HEAD],
      [900, HEAD],
    ])('at an offset of %d has collapsed by %d', async (offset, by) => {
      await show()

      await scroll(offset)

      expect(collapsed()).toBe(by)
    })

    it('opens again only at the top, with the scroll', async () => {
      await show()

      await scroll(900)
      await scroll(HEAD)
      expect(collapsed()).toBe(HEAD)

      await scroll(HEAD - 10)
      expect(collapsed()).toBe(HEAD - 10)
    })

    // What keeps the content still; its boxes are in the bar's yoga.test.tsx.
    it('never changes size, and starts the content under its head', async () => {
      await show()
      const before = styleOf(screen.getByTestId('bar').props.style)

      await scroll(40)
      await scroll(900)

      const after = styleOf(screen.getByTestId('bar').props.style)
      expect(before).toMatchObject({ marginBottom: -HEAD })
      expect(after).toEqual(before)
      expect(paddingOf('paddingTop')).toBe(HEAD)
    })

    it('slides the head’s words with its paper, under the row', async () => {
      await show()

      await scroll(40)

      expect(shiftOf('app-bar-large')).toEqual([{ translateY: -40 }])
      expect(shiftOf('app-bar-paper')).toEqual([{ translateY: -40 }])
      const cover = screen.getByTestId('app-bar-cover')
      expect(styleOf(cover.props.style)).toMatchObject({
        backgroundColor: colors.paper,
        bottom: 0,
        end: 0,
        start: 0,
        top: 0,
      })
      expect(styleOf(provider().props.style)).toMatchObject({ zIndex: 1 })
      expect(styleOf(hidden('app-bar-head').props.style).zIndex).toBe(undefined)
      expect(styleOf(screen.getByTestId('bar').props.style)).toMatchObject({
        zIndex: 1,
      })
    })

    // A drag that begins on the head, or on the content where the head was, is
    // the scroll view's.
    it.each([0, 900])('takes no touch of its own at %d', async (offset) => {
      await show({ kicker: 'Kicker', subtitle: 'Subtitle' })
      await scroll(offset)

      expect(touchesOf(hidden('app-bar-large-words'))).toBe('none')
      expect(touchesOf(hidden('app-bar-kicker'))).toBe('none')
      // Every view from the head's words up to the bar, the paper's clip, and
      // what each does with a touch.
      const touches: unknown[] = [touchesOf(paperClip())]
      for (
        let view: null | TestInstance = hidden('app-bar-large');
        view !== null;
        view = view.props.testID === 'bar' ? null : view.parent
      ) {
        touches.push(touchesOf(view))
      }
      expect(touches).toEqual([
        'none',
        offset === 0 ? 'box-none' : 'none',
        ...Array.from({ length: 3 }, () => 'box-none'),
      ])
    })

    // TalkBack finds nothing under a finger in a view that takes no touch.
    it('leaves its words to a screen reader’s finger on Android', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await show({ kicker: 'Kicker' })
      expect(touchesOf(hidden('app-bar-kicker'))).toBe('box-none')
      expect(touchesOf(hidden('app-bar-large-words'))).toBe('box-none')

      await scroll(900)
      expect(touchesOf(hidden('app-bar-small'))).toBe('box-none')
      expect(touchesOf(hidden('app-bar-large'))).toBe('none')
    })

    it('starts the scroll indicator under its head', async () => {
      await show()

      expect(scroller().props.scrollIndicatorInsets).toEqual({ top: HEAD })
    })

    it('opens collapsed on a screen that opens scrolled', async () => {
      await render(<Screen initialOffset={400} />)

      expect(collapsed()).toBe(HEAD)
      expect(opacityOf('app-bar-small')).toBe(1)
      expect(opacityOf('app-bar-large-words')).toBe(0)
      expect(screen.getAllByRole('heading')).toHaveLength(1)
    })

    it('draws the hairline over the last 8dp of the collapse', async () => {
      await show()

      await scroll(HEAD - 8)
      expect(opacityOf('app-bar-rule')).toBe(0)

      await scroll(HEAD - 4)
      expect(opacityOf('app-bar-rule')).toBe(0.5)

      await scroll(HEAD)
      expect(opacityOf('app-bar-rule')).toBe(1)
    })

    it('draws the hairline of a small bar once anything is scrolled', async () => {
      await show({ size: 'sm' })
      expect(opacityOf('app-bar-rule')).toBe(0)

      await scroll(1)

      expect(opacityOf('app-bar-rule')).toBe(1)
      expect(paddingOf('paddingTop')).toBe(0)
    })

    it('slides a fill of the call site’s own with its paper', async () => {
      await show({ style: { backgroundColor: 'red', paddingEnd: 8 } })

      const bar = styleOf(screen.getByTestId('bar').props.style)
      expect(bar).toMatchObject({ paddingEnd: 8 })
      expect(bar).not.toHaveProperty('backgroundColor')
      expect(
        getAnimatedStyle(screen.getByTestId('app-bar-paper')),
      ).toMatchObject({ backgroundColor: 'red' })
    })
  })

  describe('the headline', () => {
    it('is always readable: the two add to one at every offset', async () => {
      await show()

      for (let offset = 0; offset <= HEAD; offset += 1) {
        await scroll(offset)
        const large = opacityOf('app-bar-large-words')
        const small = opacityOf('app-bar-small')

        expect(large + small).toBeCloseTo(1)
      }
    })

    // Where a bar can be left under reduced motion.
    it('is one headline at full strength wherever the handover is not', async () => {
      await show()

      for (let offset = 0; offset <= HEAD; offset += 1) {
        if (offset > FROM && offset < TO) {
          continue
        }
        await scroll(offset)

        expect([
          opacityOf('app-bar-large-words'),
          opacityOf('app-bar-small'),
        ]).toEqual(offset <= FROM ? [1, 0] : [0, 1])
      }
    })

    it('hands over by where the first line was laid out', async () => {
      await show({ kicker: 'Kicker' })
      await layHead(HEAD + 32)
      await fireEvent(hidden('app-bar-large-words'), 'layout', {
        nativeEvent: { layout: { height: 104, width: 400, x: 0, y: 40 } },
      })

      await scroll(40 + 0.25 * LINE)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0)

      await scroll(40 + 0.45 * LINE)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0.5)
    })

    // Android grows a large text by less than the text size says.
    it('hands over by the first line as it was drawn', async () => {
      const line = 64
      await show()
      await fireEvent(
        screen.getByRole('heading', { name: 'Headline' }),
        'textLayout',
        { nativeEvent: { lines: [{ height: line }, { height: 10 }] } },
      )

      await scroll(spacing.kansoSm + 0.25 * line)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0)

      await scroll(spacing.kansoSm + 0.45 * line)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0.5)

      await scroll(spacing.kansoSm + 0.65 * line)
      expect(opacityOf('app-bar-small')).toBeCloseTo(1)
    })

    it('is a line in the row and as many as it needs in the head', async () => {
      await show({ subtitle: 'Subtitle' })

      expect(linesOf('app-bar-small')).toEqual([1, 1])
      expect(linesOf('app-bar-large-words')).toEqual([undefined, undefined])
    })

    it('is one heading of one name, before, at and after the handover', async () => {
      await show({ subtitle: 'Supporting line of the bar' })

      for (const offset of [0, FROM, TO, HEAD, 900, 0]) {
        await scroll(offset)

        expect(screen.getAllByRole('heading')).toHaveLength(1)
        expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
        expect(screen.getAllByText('Supporting line of the bar')).toHaveLength(
          1,
        )
      }
    })

    it('hands the ref on to the headline a screen reader finds', async () => {
      const headlineRef = createRef<ComponentRef<typeof Text>>()
      await show({ headlineRef })
      const large = headlineRef.current

      await scroll(HEAD)
      expect(headlineRef.current).not.toBeNull()
      expect(headlineRef.current).not.toBe(large)

      await scroll(0)
      expect(headlineRef.current).toBe(large)
    })
  })

  describe('the shorter headline', () => {
    const WHOLE = 'A headline that holds $1,245.32 overall'
    const FIGURE = '$1,245.32'
    // A headline that draws words of its own, which cannot be read off it.
    const DRAWN = <Drawn>{WHOLE}</Drawn>

    it('is what the row says, and the head says the whole one', async () => {
      await show({ collapsedHeadline: FIGURE, headline: WHOLE })

      const words = { includeHiddenElements: true }
      expect(
        within(hidden('app-bar-small')).getByRole('heading', words),
      ).toHaveTextContent(FIGURE)
      expect(
        within(hidden('app-bar-small')).queryByText(WHOLE, words),
      ).toBeNull()
      expect(
        within(hidden('app-bar-large')).getByText(WHOLE, words),
      ).toBeTruthy()
      expect(
        within(hidden('app-bar-large')).queryByText(FIGURE, words),
      ).toBeNull()
    })

    it('is one heading of the whole headline’s name at every offset', async () => {
      await show({ collapsedHeadline: FIGURE, headline: WHOLE })

      for (let offset = 0; offset <= HEAD; offset += 1) {
        await scroll(offset)

        expect(screen.getAllByRole('heading')).toHaveLength(1)
        expect(screen.getByRole('heading', { name: WHOLE })).toBeTruthy()
      }
    })

    it('is named by the words drawn where the headline draws its own', async () => {
      await show({ collapsedHeadline: FIGURE, headline: DRAWN })
      await draws('A headline that ', 'holds $1,245.32 ', 'overall')

      await scroll(HEAD)
      expect(screen.getAllByRole('heading')).toHaveLength(1)
      expect(screen.getByRole('heading', { name: WHOLE })).toBeTruthy()

      // And follows them, whatever drew them anew.
      await draws('A headline that ', 'holds $9.00')
      expect(
        screen.getByRole('heading', { name: 'A headline that holds $9.00' }),
      ).toBeTruthy()
    })

    // The component says nothing of its words, and those around it are not
    // the whole of the headline.
    it('is named by the words drawn where only some can be read off it', async () => {
      await show({
        collapsedHeadline: FIGURE,
        headline: (
          <>
            A headline that holds <Figure /> overall
          </>
        ),
      })
      await draws('A headline that ', 'holds $1,245.32\n', 'overall \uFFFC')

      await scroll(HEAD)
      expect(screen.getByRole('heading', { name: WHOLE })).toBeTruthy()
    })

    it('forgets the words drawn once the headline draws none', async () => {
      await show({ collapsedHeadline: FIGURE, headline: DRAWN })
      await draws(WHOLE)
      await scroll(HEAD)
      expect(screen.getByRole('heading', { name: WHOLE })).toBeTruthy()

      await draws('\uFFFC')
      expect(screen.queryByRole('heading', { name: WHOLE })).toBeNull()
    })

    it('holds the whole headline in the row’s heading on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await show({ collapsedHeadline: FIGURE, headline: WHOLE })
      const heading = within(hidden('app-bar-small')).getByRole('heading', {
        includeHiddenElements: true,
      })
      const words = { includeHiddenElements: true }

      expect(heading.props['aria-label']).toBeUndefined()
      expect(within(heading).getByText(WHOLE, words)).toBeTruthy()
      expect(
        within(heading).getByText(FIGURE, words).props['aria-hidden'] ??
          within(heading).getByText(FIGURE, words).props
            .accessibilityElementsHidden,
      ).toBe(true)
    })

    it('keeps the one heading as its words change, come and go', async () => {
      await show({ collapsedHeadline: FIGURE, headline: WHOLE })
      await scroll(HEAD)
      const heading = screen.getByRole('heading')

      for (const collapsedHeadline of [
        '$9.00',
        <Figure key="a" />,
        undefined,
      ]) {
        await screen.rerender(
          <Screen collapsedHeadline={collapsedHeadline} headline={WHOLE} />,
        )
        await run()

        expect(screen.getByRole('heading')).toBe(heading)
      }
    })

    it('leaves a press on its words to the screen, whatever the whole one holds', async () => {
      await show({ collapsedHeadline: FIGURE, headline: LINK })
      expect(touchesOf(hidden('app-bar-large-words'))).toBe('box-none')

      await scroll(HEAD)
      expect(touchesOf(hidden('app-bar-small'))).toBe('none')
    })

    it.each([undefined, null, false, ''])(
      'is the headline without one: %p',
      async (collapsedHeadline) => {
        await show({ collapsedHeadline, headline: WHOLE })
        await scroll(HEAD)

        expect(screen.getByRole('heading')).toHaveTextContent(WHOLE)
        expect(screen.getByRole('heading').props['aria-label']).toBeUndefined()
      },
    )

    it('is not for a bar with no page head', async () => {
      await show({ collapsedHeadline: FIGURE, headline: WHOLE, size: 'sm' })

      expect(screen.getByRole('heading')).toHaveTextContent(WHOLE)
      expect(screen.queryByText(FIGURE)).toBeNull()
    })
  })

  describe('the room of the shorter headline', () => {
    const WHOLE = 'A headline that holds $1,245.32 overall'
    const FIGURE = '$1,245.32'
    const WORDS = 'A headline that…'
    // The smallest type over the row's own.
    const LEAST = typography.labelSmallSize / typography.tSectionSize

    async function shown(props: Partial<AppBarProps> = {}) {
      await show({
        collapsedHeadline: FIGURE,
        headline: WHOLE,
        subtitle: 'Supporting line',
        ...props,
      })
      await scroll(HEAD)
    }

    it.each([
      ['more than it takes', 200, 100, 1],
      ['a little less', 91, 100, 0.9],
      ['about half', 101, 200, 0.5],
    ])(
      'sets it to fit where there is %s',
      async (_name, room, words, share) => {
        await shown()
        await fit(room, words)

        expect(screen.getByRole('heading')).toHaveTextContent(FIGURE)
        const [figure, subtitle] = rowType()
        expect(figure.fontSize).toBeCloseTo(typography.tSectionSize * share)
        expect(subtitle.fontSize).toBeCloseTo(
          Math.max(
            typography.tBodySmallSize * share,
            typography.labelSmallSize,
          ),
        )
      },
    )

    // On a device a view is an instance of an `HTMLElement` React Native
    // declares, whose nodes have no attributes to ask for.
    it('fits words that hold an element where a view is an HTMLElement', async () => {
      const element = { firstElementChild: { firstElementChild: null } }
      const { prototype: views }: { readonly prototype: object } = View
      Object.assign(globalThis, {
        HTMLElement: {
          [Symbol.hasInstance]: (value: unknown) =>
            typeof value === 'object' &&
            value !== null &&
            'measureInWindow' in value,
        },
      })
      Object.defineProperty(views, 'firstElementChild', {
        configurable: true,
        get: () => element,
      })

      try {
        await shown({ collapsedHeadline: <Text>{FIGURE}</Text> })
        await fit(91, 100)

        expect(screen.getByRole('heading')).toHaveTextContent(FIGURE)
        expect(rowType()[0].fontSize).toBeCloseTo(typography.tSectionSize * 0.9)
      } finally {
        Reflect.deleteProperty(globalThis, 'HTMLElement')
        Reflect.deleteProperty(views, 'firstElementChild')
      }
    })

    it('keeps the line’s height as its type shrinks', async () => {
      await shown()
      await fit(91, 100)

      expect(typeOf(screen.getByRole('heading')).lineHeight).toBe(
        typography.tSectionLineHeight,
      )
    })

    it('shows the whole headline, at its own size, where the smallest is too wide', async () => {
      await shown()
      const words = 200
      await fit(LEAST * words, words)

      const heading = screen.getByRole('heading')
      expect(heading).toHaveTextContent(WHOLE)
      expect(heading.props['aria-label']).toBeUndefined()
      expect(heading.props.adjustsFontSizeToFit).not.toBe(true)
      expect(rowType().map(({ fontSize }) => fontSize)).toEqual([
        typography.tSectionSize,
        typography.tBodySmallSize,
      ])
    })

    it('shows the words it is given for that, under the headline’s name', async () => {
      await shown({ collapsedHeadlineFallback: WORDS })
      await fit(40, 200)

      const heading = screen.getByRole('heading', { name: WHOLE })
      expect(heading).toHaveTextContent(WORDS)
      expect(rowType()[0]?.fontSize).toBe(typography.tSectionSize)
    })

    it('has it back once there is room, whichever of the two is shown', async () => {
      await shown({ collapsedHeadlineFallback: WORDS })
      const heading = screen.getByRole('heading')

      for (const [room, text] of [
        [40, WORDS],
        [90, WORDS],
        [150, FIGURE],
        [90, WORDS],
      ] as const) {
        await fit(room, 200)
        expect(screen.getByRole('heading')).toBe(heading)
        expect(heading).toHaveTextContent(text)
      }
    })

    it('fits words that change by themselves', async () => {
      await shown()
      await fit(100, 90)
      await layWidth('app-bar-measure', 150)

      expect(rowType()[0]?.fontSize).toBeCloseTo(
        (typography.tSectionSize * 99) / 150,
      )
    })

    it('has native shrink it in the frame before its width is told', async () => {
      await shown()

      const heading = screen.getByRole('heading')
      expect(heading.props.adjustsFontSizeToFit).toBe(true)
      expect(heading.props.minimumFontScale).toBeUndefined()
    })

    it('is measured before it is painted', async () => {
      const restore = await measuring(100, 'offsetWidth')
      try {
        await render(
          <Screen collapsedHeadline={FIGURE} headline={WHOLE} size="lg" />,
        )
        // Both are as wide, so the spare is what it gives up.
        expect(rowType()[0]?.fontSize).toBeCloseTo(
          typography.tSectionSize * 0.99,
        )
      } finally {
        restore()
      }
    })

    it('leaves a headline without one to be cut', async () => {
      await shown({ collapsedHeadline: undefined })
      await layWidth('app-bar-small', 40)

      expect(rowType()[0]?.fontSize).toBe(typography.tSectionSize)
      expect(screen.getByRole('heading').props.adjustsFontSizeToFit).not.toBe(
        true,
      )
      expect(
        screen.queryByTestId('app-bar-measure', {
          includeHiddenElements: true,
        }),
      ).toBeNull()
    })

    it('has the measured copy read by nobody', async () => {
      await shown()

      expect(screen.queryByTestId('app-bar-measure')).toBeNull()
      expect(screen.getAllByText(FIGURE)).toHaveLength(1)
    })
  })

  describe('the text size', () => {
    it.each([undefined, '$1,245.32'])(
      'grows the row’s two lines by 1.4 at most, and the head’s all the way: %p',
      async (collapsedHeadline) => {
        await show({ collapsedHeadline, subtitle: 'Supporting line' })

        // The copy a shorter headline is measured by grows as the line does.
        expect(limitsOf('app-bar-small')).toEqual(
          collapsedHeadline === undefined ? [1.4, 1.4] : [1.4, 1.4, 1.4],
        )
        expect(limitsOf('app-bar-large')).toEqual([undefined, undefined])
      },
    )

    it('grows a bar with no page head all the way', async () => {
      await show({ size: 'sm', subtitle: 'Supporting line' })

      expect(limitsOf('app-bar-small')).toEqual([undefined, undefined])
    })
  })

  describe('the kicker', () => {
    const KICKER = 20

    it('fades over its own line as it goes under the row', async () => {
      await show({ kicker: 'Kicker' })
      await layKicker(KICKER)

      await scroll(spacing.kansoSm)
      expect(opacityOf('app-bar-kicker')).toBe(1)

      await scroll(spacing.kansoSm + KICKER / 2)
      expect(opacityOf('app-bar-kicker')).toBe(0.5)

      await scroll(spacing.kansoSm + KICKER)
      expect(opacityOf('app-bar-kicker')).toBe(0)
    })

    it('has faded before its top could leave the row', async () => {
      await show({ kicker: 'Kicker' })
      await layKicker(120)

      await scroll(56)

      expect(opacityOf('app-bar-kicker')).toBe(0)
    })

    it('takes its controls with it, and leaves their room', async () => {
      await show({ kicker: BACK, kickerLayout: 'row' })
      await layKicker(KICKER)
      expect(touchesOf(hidden('app-bar-kicker'))).toBe('box-none')
      expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()

      // Gone, and the headline still in the head.
      await scroll(spacing.kansoSm + KICKER)
      expect(opacityOf('app-bar-small')).toBe(0)
      expect(
        screen.queryByRole('button', { includeHiddenElements: true }),
      ).toBeNull()
      expect(kickerStyle()).toMatchObject({ height: KICKER })

      await scroll(0)
      expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
      expect(kickerStyle()).not.toHaveProperty('height')
    })

    it('leaves a link in the headline to be pressed', async () => {
      await show({ headline: LINK })

      expect(touchesOf(hidden('app-bar-large-words'))).toBe('box-none')

      await scroll(HEAD)
      expect(screen.getAllByRole('link')).toHaveLength(1)
      expect(touchesOf(screen.getByTestId('app-bar-small'))).toBe('box-none')
    })
  })

  describe('let go halfway', () => {
    it.each([
      [30, 0],
      [HEAD / 2 - 1, 0],
      [HEAD / 2, HEAD],
      [60, HEAD],
    ])('at %d settles at %d', async (offset, end) => {
      await show()

      await drag(10, offset)
      await run(50 + motion.durationMedium1 + 50)

      expect(at).toBeCloseTo(end)
    })

    it('settles over the motion token, not at once', async () => {
      await show()

      await drag(60)
      await run(50 + motion.durationMedium1 / 4)

      expect(at).toBeGreaterThan(60)
      expect(at).toBeLessThan(HEAD)
    })

    it('settles on the easing token, most of the way in its first half', async () => {
      await show()

      await drag(60)
      await run(50 + motion.durationMedium1 / 2)

      const [x1, y1, x2, y2] = motion.easingStandard
      const eased = Easing.bezierFn(x1, y1, x2, y2)
      // Two frames either way of the half, since the wait ends on one.
      const frames = 32 / motion.durationMedium1
      expect(eased(0.5 - frames)).toBeGreaterThan(0.6)
      expect(at).toBeGreaterThan(60 + (HEAD - 60) * eased(0.5 - frames))
      expect(at).toBeLessThan(60 + (HEAD - 60) * eased(0.5 + frames))
    })

    // The scroll event that answers a settling step comes a frame after it, and
    // none comes here until the test sends one.
    it.each(['ios', 'web'] as const)(
      'on %s moves the bar in the step that moves the content',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        await show()

        await drag(60)
        await run(50 + motion.durationMedium1 / 4)
        expect(at).toBeGreaterThan(60)
        expect(collapsed()).toBeCloseTo(at)

        await run(motion.durationMedium1)
        expect(collapsed()).toBeCloseTo(HEAD)

        // Then the finger has the bar again.
        await scroll(20)
        expect(collapsed()).toBe(20)
      },
    )

    // Android can run the scroll a frame after it is asked for.
    it('on Android moves the bar with the event that says the content moved', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await show()

      await drag(60)
      await run(50 + motion.durationMedium1 / 4)
      expect(at).toBeGreaterThan(60)
      expect(collapsed()).toBe(60)

      await scroll(at)
      expect(collapsed()).toBeCloseTo(at)

      await run(motion.durationMedium1)
      expect(at).toBeCloseTo(HEAD)
      expect(collapsed()).toBeLessThan(HEAD)

      await scroll(at)
      expect(collapsed()).toBeCloseTo(HEAD)
    })

    // A page that fits scrolls once a keyboard takes room under it, and one
    // whose room at the end is still to be drawn scrolls by less than the head.
    describe.each(['android', 'ios'] as const)('on %s', (os) => {
      it.each([
        ['fits but for the keyboard', VIEWPORT - 50, 0],
        ['scrolls by less than the head', VIEWPORT + 60, 0],
        ['ends just short of the head', VIEWPORT + HEAD - 2, 0],
        [
          'ends a rounding short of the head',
          VIEWPORT + HEAD - 0.6,
          HEAD - 0.6,
        ],
        ['ends exactly at the head', VIEWPORT + HEAD, HEAD],
        ['ends just past the head', VIEWPORT + HEAD + 1, HEAD],
      ])('a page that %s settles with its bar', async (_page, height, end) => {
        jest.replaceProperty(Platform, 'OS', os)
        await show({}, height - HEAD)

        await drag(50)
        await run(50 + motion.durationMedium1 + 50)
        expect(at).toBeCloseTo(end)

        await scroll(at)
        await run(1000)
        expect(collapsed()).toBeCloseTo(end)
        expect(at).toBeCloseTo(end)
      })
    })

    it('gives the bar back to a finger that stops the settling', async () => {
      await show()
      await drag(60)
      await run(100)

      await fireEvent(scroller(), 'touchStart', { nativeEvent: {} })
      await scroll(40)
      expect(collapsed()).toBe(40)

      await fireEvent(scroller(), 'touchEnd', { nativeEvent: { touches: [] } })
      await run(100)
      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
      await scroll(30)
      expect(collapsed()).toBe(30)
    })

    it('waits for the last of two quick drags', async () => {
      await show()
      await drag(30)
      await run(20)

      // Down again before the wait is over, and still.
      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('stops under a finger put down without moving, and goes on after it', async () => {
      await show()
      await drag(60)
      await run(100)
      expect(at).toBeGreaterThan(60)

      await fireEvent(scroller(), 'touchStart', { nativeEvent: {} })
      await run()
      scrollTo.mockClear()
      await run(1000)
      expect(scrollTo).not.toHaveBeenCalled()

      // One of two fingers up is not the last.
      await fireEvent(scroller(), 'touchEnd', { nativeEvent: { touches: [1] } })
      await run(1000)
      expect(scrollTo).not.toHaveBeenCalled()

      await scroll(at)
      await fireEvent(scroller(), 'touchEnd', { nativeEvent: { touches: [] } })
      await run(1000)
      expect(at).toBeCloseTo(HEAD)
    })

    it('leaves a finger that starts to drag to the drag', async () => {
      await show()
      await fireEvent(scroller(), 'touchStart', { nativeEvent: {} })
      await run()
      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
      await scroll(60)
      await fireEvent(scroller(), 'touchCancel', { nativeEvent: {} })
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('does not settle a screen a finger has stopped the fling of', async () => {
      await show()
      await drag(10)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      await scroll(60)
      await fireEvent(scroller(), 'touchStart', { nativeEvent: {} })
      await run()
      await fireEvent(scroller(), 'momentumScrollEnd', eventAt(at))
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('waits for a fling that is slow to move', async () => {
      await show()
      await drag(30)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('does not settle a screen that is still moving', async () => {
      await show()
      await drag(30)
      await run(20)
      await scroll(34)
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('leaves a bar at either end, and a screen past it, alone', async () => {
      await show()

      for (const offset of [0, HEAD, 900]) {
        await drag(offset)
        await run(1000)
      }

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('gives way to a new touch at once', async () => {
      await show()
      await drag(60)
      await run(100)
      const taken = at

      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
      scrollTo.mockClear()
      await run(1000)

      expect(taken).toBeGreaterThan(60)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('waits for a fling to end, which passes through without a stop', async () => {
      await show()

      await drag(10)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      for (const offset of [30, 60, 200]) {
        await scroll(offset)
        await run(100)
      }
      await fireEvent(scroller(), 'momentumScrollEnd', eventAt(at))
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
      expect(at).toBe(200)
    })

    it('settles where a fling dies inside the head', async () => {
      await show()

      await drag(10)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      await scroll(60)
      await run(1000)
      expect(scrollTo).not.toHaveBeenCalled()

      await fireEvent(scroller(), 'momentumScrollEnd', eventAt(at))
      await run(1000)

      expect(at).toBeCloseTo(HEAD)
    })

    // Native brings the page back to its new end, and says so in an event.
    it('settles a page that gets shorter under it', async () => {
      await show()
      await scroll(400)

      content = VIEWPORT + 40
      await scroll(40)
      await run(1000)

      expect(scrollTo).toHaveBeenLastCalledWith(0)
      expect(collapsed()).toBe(0)
    })

    // It can still scroll by some of the head, so the bar gives it the rest as
    // room at its end. Android says nothing of that by a scroll event.
    it.each([
      [HEAD / 2 - 1, 0],
      [HEAD / 2, HEAD],
      [HEAD - 5, HEAD],
    ])(
      'settles a page left with %ddp to scroll by its new end, at %d',
      async (left, end) => {
        await show()
        await scroll(400)

        content = VIEWPORT + left
        await scroll(left)
        await fireEvent(scroller(), 'contentSizeChange', 400, content)
        expect(paddingOf('paddingBottom')).toBe(HEAD - left)
        // However slow the screen is to draw it.
        await run(200)
        expect(scrollTo).not.toHaveBeenCalled()
        content = VIEWPORT + HEAD
        await fireEvent(scroller(), 'contentSizeChange', 400, content)
        await run(50 + motion.durationMedium1 + 50)

        expect(scrollTo).toHaveBeenLastCalledWith(end)
      },
    )

    // To the millisecond before, and then by the few frames it takes to begin.
    it('waits half a second for that room, and settles open without it', async () => {
      await show()
      await scroll(400)

      content = VIEWPORT + HEAD - 5
      await scroll(HEAD - 5)
      await run(ROOM_WAIT - 1)
      expect(scrollTo).not.toHaveBeenCalled()
      await run(1 + FRAME * 3)
      expect(scrollTo).toHaveBeenCalled()

      await run(motion.durationMedium1)
      expect(scrollTo).toHaveBeenLastCalledWith(0)
    })

    // As a screen that scrolls itself there does, with no finger to lift.
    it('leaves a page that never got shorter where it is as it is laid out', async () => {
      await show()
      await scroll(40)

      await fireEvent(scroller(), 'contentSizeChange', 400, content + 100)
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('leaves one that has been given its room alone from then on', async () => {
      await show()
      await scroll(400)
      content = VIEWPORT + HEAD - 5
      await scroll(HEAD - 5)
      content = VIEWPORT + HEAD
      await fireEvent(scroller(), 'contentSizeChange', 400, content)
      await run(1000)
      expect(scrollTo).toHaveBeenLastCalledWith(HEAD)

      await scroll(40)
      scrollTo.mockClear()
      await fireEvent(scroller(), 'contentSizeChange', 400, content + 100)
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it.each([
      ['which waits for no room', false],
      ['whatever room it is laid out with since', true],
    ])('settles one open on the web, %s', async (_name, isLaidOut) => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await show()
      await scroll(400)

      content = VIEWPORT + HEAD - 5
      await scroll(HEAD - 5)
      if (isLaidOut) {
        await fireEvent(scroller(), 'contentSizeChange', 400, VIEWPORT + HEAD)
      }
      await run(50 + motion.durationMedium1 + 50)

      expect(scrollTo).toHaveBeenLastCalledWith(0)
    })

    it('leaves a page that gets shorter under a finger to it', async () => {
      await show()
      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(0))
      await scroll(400)

      content = VIEWPORT + 40
      await scroll(40)
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
      expect(collapsed()).toBe(40)
    })

    it('leaves a page that gets longer where it is', async () => {
      await show()
      await scroll(40)

      content = LONG * 2
      await scroll(41)
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('settles at the end on a page whose content came after it', async () => {
      await show({}, VIEWPORT - HEAD - 100)
      content = VIEWPORT + 30
      await fireEvent(scroller(), 'contentSizeChange', 400, content)
      expect(paddingOf('paddingBottom')).toBe(HEAD - 30)
      content = VIEWPORT + HEAD
      await fireEvent(scroller(), 'contentSizeChange', 400, content)

      await drag(20, 60)
      await run(1000)

      expect(scrollTo).toHaveBeenLastCalledWith(HEAD)
      expect(collapsed()).toBe(HEAD)
    })

    it('rests where it is under reduced motion, and still follows the scroll', async () => {
      mockReducedMotion = true
      await show()

      await drag(30)
      await run(1000)

      expect(collapsed()).toBe(30)
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  describe('the room at the end', () => {
    it.each([
      ['fits under the expanded bar', VIEWPORT - HEAD, 0],
      ['overflows it by a little', VIEWPORT - HEAD + 10, HEAD - 10],
      ['overflows it by the head', VIEWPORT, 0],
      ['is long', LONG, 0],
    ])('of content that %s', async (_name, height, room) => {
      await show({}, height)

      expect(paddingOf('paddingBottom')).toBe(room)
    })

    it('stays put once it is drawn into the content', async () => {
      await show({}, VIEWPORT - HEAD + 10)

      await fireEvent(
        scroller(),
        'contentSizeChange',
        400,
        VIEWPORT + 10 + (HEAD - 10),
      )

      expect(paddingOf('paddingBottom')).toBe(HEAD - 10)
    })

    // A size on its way from before the room was drawn has none of it in it.
    it('stays put as a size from before it was drawn arrives late', async () => {
      await show({}, VIEWPORT - HEAD + 10)
      const before = VIEWPORT + 10
      const rooms: unknown[] = []

      for (const height of [before, before + HEAD - 10, before + HEAD - 10]) {
        await fireEvent(scroller(), 'contentSizeChange', 400, height)
        rooms.push(paddingOf('paddingBottom'))
      }

      expect(rooms).toEqual([HEAD - 10, HEAD - 10, HEAD - 10])
    })

    it('goes once the content grows past it', async () => {
      await show({}, VIEWPORT - HEAD + 10)

      await fireEvent(scroller(), 'contentSizeChange', 400, LONG)

      expect(paddingOf('paddingBottom')).toBe(0)
    })

    it('comes from the scroll for a view whose layout is not handed over', async () => {
      content = VIEWPORT + 10
      await render(<Screen />)

      await scroll(5)

      expect(paddingOf('paddingBottom')).toBe(HEAD - 10)
    })
  })

  describe('a head that changes height', () => {
    it('keeps the content where it is under a collapsed bar', async () => {
      await show()
      await scroll(400)

      await layHead(HEAD + LINE)

      expect(paddingOf('paddingTop')).toBe(HEAD + LINE)
      expect(at).toBe(400 + LINE)
    })

    it('keeps the content where it is as a small bar becomes large', async () => {
      await show({ size: 'sm' })
      await scroll(400)

      await screen.rerender(<Screen size="lg" />)
      await run()

      expect(paddingOf('paddingTop')).toBe(HEAD)
      expect(at).toBe(400 + HEAD)
    })

    it('opens a small bar that becomes large at the top', async () => {
      await show({ size: 'sm' })

      await screen.rerender(<Screen size="lg" />)
      await run()

      expect(scrollTo).not.toHaveBeenCalled()
      expect(collapsed()).toBe(0)
    })

    it('scrolls nothing while the bar is open', async () => {
      await show()
      await scroll(20)

      await layHead(HEAD + LINE)

      expect(scrollTo).not.toHaveBeenCalled()
    })

    // The offset it opened at counts the head in, however tall that is.
    it('scrolls nothing as a screen that opens scrolled is laid out', async () => {
      await render(<Screen initialOffset={400} />)
      await run()

      await layHead(HEAD + LINE)

      expect(paddingOf('paddingTop')).toBe(HEAD + LINE)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    // A new bar tells the height it worked out and the one it measured in one
    // commit, with no scroll reported between the two.
    it.each<[string, 'lg' | 'sm', string, number]>([
      ['a small bar becomes a large one', 'sm', 'first', 400 + 136],
      ['another bar takes its place', 'lg', 'second', 400],
    ])(
      'keeps the content where it is as %s with two lines',
      async (_name, size, barKey, end) => {
        const restore = await measuring(136)
        try {
          await show({ barKey: 'first', size })
          if (size === 'lg') {
            await layHead(136)
          }
          await scroll(400)

          await screen.rerender(<Screen barKey={barKey} size="lg" />)
          await run()
          await layHead(136)

          expect(paddingOf('paddingTop')).toBe(136)
          expect(at).toBe(end)
        } finally {
          restore()
        }
      },
    )

    it('is measured before it is painted, by its layout and not its scale', async () => {
      const restore = await measuring(136)
      try {
        await render(<Screen />)
        expect(paddingOf('paddingTop')).toBe(136)

        // The layout event has the fraction `offsetHeight` rounds away, and
        // a render after it leaves that be.
        await layHead(136.4)
        await scroll(400)
        expect(paddingOf('paddingTop')).toBe(136.4)
      } finally {
        restore()
      }
    })
  })
})
