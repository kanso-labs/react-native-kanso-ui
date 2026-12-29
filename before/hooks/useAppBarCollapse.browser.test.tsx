/// <reference lib="dom" />
import type { ReactNode } from 'react'

import { composeStories } from '@storybook/react'
import { Fragment, useEffect, useState } from 'react'
import { AppRegistry, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import type { AppBarProps } from '../components/app-bar'

import { AppBar } from '../components/app-bar'
import * as stories from '../components/app-bar/index.stories'
import { Button } from '../components/button'
import { Link } from '../components/link'
import { PlusGlyph } from '../glyphs'
import { chromiumNameOf } from '../testing/chromium'
import { ThemeScope } from '../theme-scope'
import { useAppBarCollapse } from './useAppBarCollapse'

// What an app bar that collapses with the scroll does to its screen, which
// needs layout, so it is measured in Chromium through `npm run test:storybook`:
// the content stays right under the bar's foot at every offset, the scroll
// view never changes size, and a screen that only just overflows can still
// collapse the bar whole. So is what a press meets where the bar's head is and
// was, and what the keyboard reaches. A device's own scroll is read on a
// device.

const SCREEN = { height: 600, width: 360 }
const FILL = { flex: 1 }
// The bar of 162dp, a subtitle's, and the 56dp it collapses to.
const EXPANDED = 162
const TOP_BAR = 56

const METRICS = {
  frame: { height: 600, width: 360, x: 0, y: 0 },
  insets: { bottom: 0, left: 0, right: 0, top: 0 },
}

type Mounted = {
  readonly container: HTMLElement
  readonly root: undefined | { readonly unmount: () => void }
}

type ScreenProps = {
  /** The bar's own props, over a headline and a subtitle of words. */
  readonly bar?: Partial<AppBarProps>
  /** How tall the content is, without the bar's room. */
  readonly content: number
  /** Whether the screen leaves the bar's room. */
  readonly inset?: boolean
}

const { CollapsingScrolled } = composeStories(stories)

const drawn: Mounted[] = []

// React Native Web's `runApplication`, which takes the element to render into
// and hands back the root, which React Native's types alone describe.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const runApplication = AppRegistry.runApplication.bind(
  AppRegistry,
) as unknown as (
  appKey: string,
  parameters: { readonly initialProps: object; readonly rootTag: HTMLElement },
) => Mounted['root']

afterEach(() => {
  clear()
  vi.restoreAllMocks()
})

function boxOf(id: string) {
  return elementOf(id).getBoundingClientRect()
}

function clear() {
  for (const { container, root } of drawn.splice(0)) {
    root?.unmount()
    container.remove()
  }
}

const ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} testID="action">
    Add item
  </Button>
)
const LONG_ACTION = (
  <Button collapsesLabel icon={<PlusGlyph />} testID="action">
    Add another item to this list
  </Button>
)
const LABELLED = { trailing: ACTION }
const DRAWN = {
  trailing: (
    <Button collapsesLabel icon={<PlusGlyph />} testID="action">
      <Words />
    </Button>
  ),
}
const LEFT_TO_RIGHT = { dir: 'ltr' }
const RIGHT_TO_LEFT = { dir: 'rtl' }

// A headline that changes its words with no render of the bar.
function Counting() {
  const [count, setCount] = useState(1)
  useEffect(() => {
    const add = () => {
      setCount((now) => now + 1)
    }
    window.addEventListener('app-bar-count', add)
    return () => {
      window.removeEventListener('app-bar-count', add)
    }
  }, [])

  return <Text>A headline that holds {count}</Text>
}

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

function Figure() {
  return <Text>$1,245.32</Text>
}

// The links that take the focus, by their words.
function focusable() {
  const links = document.querySelectorAll('[role="link"]')
  return [...links].flatMap((link) => {
    if (!(link instanceof HTMLElement)) {
      return []
    }
    // A link made `inert` while it has the focus keeps it until the next frame.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    link.focus()
    return document.activeElement === link ? [link.textContent] : []
  })
}

async function frames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await frames(count - 1)
}

function headingInRow() {
  const heading = elementOf('app-bar-small').querySelector('[role="heading"]')
  if (!(heading instanceof HTMLElement)) {
    throw new TypeError('expected a heading in the row')
  }
  return heading
}

// Whether a press on the link of a title is the link's, near the foot of it.
function isLinkPressedIn(title: string): boolean {
  const link = elementOf(title).querySelector('[role="link"]')
  if (link === null) {
    throw new TypeError('expected a link')
  }
  const { bottom, left } = link.getBoundingClientRect()
  return link.contains(document.elementFromPoint(left + 10, bottom - 4))
}

// The button in the trailing slot, and the room beside it.
function laidOut() {
  const button = boxOf('action')
  const room = boxOf('app-bar-small')
  const isStart = button.left < room.left
  return {
    button: button.width,
    // The edge of the button that is the row's own end.
    end: isStart ? button.left : button.right,
    gap: isStart ? room.left - button.right : button.left - room.right,
    height: button.height,
    label: boxOf('button-label-box').width,
    room: { left: room.left, width: room.width },
  }
}

function linkInRow() {
  const link = elementOf('app-bar-small').querySelector('[role="link"]')
  if (!(link instanceof HTMLElement)) {
    throw new TypeError('expected a link in the row')
  }
  return link
}

// The foot of the bar as it is drawn, less the scroll view's top edge.
function measure() {
  const screen = boxOf('screen').top
  return {
    content: boxOf('content').top - screen,
    foot: boxOf('app-bar-paper').bottom - screen,
    view: boxOf('scroller').height,
  }
}

async function mounted(name: string, props: ScreenProps) {
  await mountedAs(name, <Screen {...props} />)
}

async function mountedAs(name: string, element: ReactNode) {
  const container = document.createElement('div')
  container.id = name
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => (
    <ThemeScope scheme="light">
      <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>
    </ThemeScope>
  ))
  const root = runApplication(name, { initialProps: {}, rootTag: container })
  drawn.push({ container, root })
  await document.fonts.ready
  await frames(10)
}

// The name Chromium gives the heading in the row.
async function nameInRow() {
  const heading = headingInRow()
  heading.id = 'app-bar-row-heading'
  return chromiumNameOf(heading.id, 'id')
}

function Screen({ bar: own, content, inset = true }: ScreenProps) {
  const { bar, contentInset, scrollView } = useAppBarCollapse()

  return (
    <View style={SCREEN} testID="screen">
      <AppBar
        headline="Headline"
        size="lg"
        subtitle="Supporting line"
        {...own}
        {...bar}
      />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={paddingFor(inset ? contentInset : NONE)}
        style={FILL}
        testID="scroller"
      >
        <View style={tall(content)} testID="content">
          <Text>Supporting line</Text>
        </View>
      </Animated.ScrollView>
    </View>
  )
}

// A headline that draws words of its own.
function Whole() {
  return <Text>A headline that holds $1,245.32</Text>
}

function Words() {
  return <>Add item</>
}

const NONE = { bottom: 0, top: 0 }

function paddingFor({ bottom, top }: { bottom: number; top: number }) {
  return { paddingBottom: bottom, paddingTop: top }
}

// What a press meets `y` below the screen's top, a little in from its start,
// where the bar's words are.
function pressedAt(y: number) {
  const { left, top } = boxOf('screen')
  const found = document.elementFromPoint(left + 40, top + y)
  if (found === null) {
    throw new TypeError('expected something to press')
  }
  return found
}

// Scrolls, and waits for the event that says so before the frames that draw it:
// under load Chromium can run several frames' callbacks before it sends one,
// and the bar hears of the scroll from nothing else.
async function scrollTo(offset: number) {
  const scroller = elementOf('scroller')
  const before = scroller.scrollTop
  const heard = new Promise((resolve) => {
    scroller.addEventListener('scroll', resolve, { once: true })
  })
  scroller.scrollTop = offset
  if (scroller.scrollTop !== before) {
    await heard
  }
  await frames(4)
}

function tall(height: number) {
  return { height }
}

const LINKED = {
  collapsedHeadline: 'Label',
  headline: <Link href="/headline">Headline</Link>,
  subtitle: undefined,
}
const UNLINKED = { ...LINKED, headline: 'Plain headline' }

// A screen whose headline is a link until it is told to be words alone.
function Unlinking() {
  const [linked, setLinked] = useState(true)
  useEffect(() => {
    const unlink = () => {
      setLinked(false)
    }
    window.addEventListener('app-bar-unlink', unlink)
    return () => {
      window.removeEventListener('app-bar-unlink', unlink)
    }
  }, [])

  return <Screen bar={linked ? LINKED : UNLINKED} content={2000} />
}

describe('a bar that collapses with the scroll', () => {
  it('keeps the content right under its foot, and the scroll view its size', async () => {
    await mounted('app-bar-long', { content: 2000 })
    const view = SCREEN.height - TOP_BAR

    expect(measure()).toEqual({ content: EXPANDED, foot: EXPANDED, view })

    for (const offset of [1, 20, 53, 90, EXPANDED - TOP_BAR]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each scroll follows the last
      await scrollTo(offset)

      expect(measure()).toEqual({
        content: EXPANDED - offset,
        foot: EXPANDED - offset,
        view,
      })
    }

    await scrollTo(700)
    expect(measure()).toEqual({ content: EXPANDED - 700, foot: TOP_BAR, view })
  })

  it('moves the head’s words with its foot, under the row', async () => {
    await mounted('app-bar-words', { content: 2000 })
    const start = boxOf('app-bar-large').top

    await scrollTo(20)

    expect(boxOf('app-bar-large').top).toBe(start - 20)
    // The headline's line starts 8dp down the head, so 12dp of it is under
    // the row, whose paper is drawn over it, before the row takes it over. Neither takes a press, nor does
    // what holds them, so each is asked for with that let go.
    const cover = elementOf('app-bar-cover')
    const words = elementOf('app-bar-large')
    for (const drawnView of [cover, words]) {
      drawnView.style.setProperty('pointer-events', 'auto', 'important')
    }
    const { bottom, top } = boxOf('app-bar-cover')
    const layers = document.elementsFromPoint(
      boxOf('screen').left + 40,
      bottom - 4,
    )
    const under = layers.findIndex((layer) => words.contains(layer))
    expect(top).toBe(boxOf('screen').top)
    expect(under).toBeGreaterThan(0)
    expect(layers.slice(0, under)).toContain(cover)
    expect(getComputedStyle(cover).backgroundColor).toBe(
      getComputedStyle(elementOf('app-bar-paper')).backgroundColor,
    )
  })

  it('leaves the content under a collapsed bar to be pressed', async () => {
    await mounted('app-bar-press', { content: 2000 })
    const scroller = elementOf('scroller')

    // The head, whose words are only words, is the scroll view's to drag.
    for (const y of [TOP_BAR + 2, 90, 130, EXPANDED - 2]) {
      expect(scroller.contains(pressedAt(y))).toBe(true)
    }

    await scrollTo(20)
    for (const y of [TOP_BAR + 2, 90, 130]) {
      expect(scroller.contains(pressedAt(y))).toBe(true)
    }

    await scrollTo(700)
    const content = elementOf('content')
    for (const y of [TOP_BAR + 2, 90, 130, EXPANDED - 2, 300]) {
      expect(content.contains(pressedAt(y))).toBe(true)
    }
    expect(scroller.contains(pressedAt(TOP_BAR - 4))).toBe(false)
  })

  it('leaves a link in the headline its press, at the top, on the way and collapsed', async () => {
    await mounted('app-bar-press-link', {
      bar: { headline: <Link href="/headline">Headline</Link> },
      content: 2000,
    })

    expect(isLinkPressedIn('app-bar-large')).toBe(true)
    await scrollTo(20)
    expect(isLinkPressedIn('app-bar-large')).toBe(true)
    await scrollTo(700)
    expect(isLinkPressedIn('app-bar-small')).toBe(true)
  })

  it('leaves one headline link for the keyboard, and no kicker’s once gone', async () => {
    await mounted('app-bar-links', {
      bar: {
        headline: <Link href="/headline">Headline</Link>,
        kicker: <Link href="/parent">Parent</Link>,
        subtitle: undefined,
      },
      content: 2000,
    })
    expect(focusable()).toEqual(['Parent', 'Headline'])

    await scrollTo(700)
    expect(focusable()).toEqual(['Headline'])
    expect(elementOf('app-bar-small').inert).toBe(false)
    expect(elementOf('app-bar-large').inert).toBe(true)

    await scrollTo(0)
    expect(focusable()).toEqual(['Parent', 'Headline'])
  })

  // The whole one is `inert` by then, whose words Chromium reads for no name.
  it.each([
    ['words', 'A headline that holds $1,245.32'],
    ['a component', <Whole key="whole" />],
    [
      'words around a component',
      <Fragment key="mixed">
        A headline that holds <Figure />
      </Fragment>,
    ],
  ])('names a shorter headline by the whole one, %s', async (_, headline) => {
    await mounted('app-bar-short-headline', {
      bar: { collapsedHeadline: '$1,245.32', headline },
      content: 2000,
    })
    await scrollTo(700)

    expect(elementOf('app-bar-large').inert).toBe(true)
    // The words shown stay inside the row, whose heading holds both.
    expect(elementOf('app-bar-small').scrollWidth).toBeLessThanOrEqual(
      elementOf('app-bar-small').clientWidth,
    )
    expect(await nameInRow()).toBe('A headline that holds $1,245.32')
  })

  it('sets a shorter headline to fit its room, or shows the headline', async () => {
    const bar = {
      collapsedHeadline: 'US$ 1,234,567.89',
      headline: 'Overall it holds US$ 1,234,567.89',
      subtitle: undefined,
    }
    await mounted('app-bar-room', { bar, content: 2000 })
    const { width } = boxOf('app-bar-measure')
    const margins = SCREEN.width - boxOf('app-bar-small').width
    const seen: unknown[] = []

    for (const share of [1.1, 0.8, 0.6, 0.45]) {
      clear()
      // oxlint-disable-next-line eslint/no-await-in-loop -- one bar at a time
      await mounted('app-bar-room', {
        bar: { ...bar, contentMaxInlineSize: margins + width * share },
        content: 2000,
      })
      // oxlint-disable-next-line eslint/no-await-in-loop -- as above
      await scrollTo(700)
      const heading = headingInRow()
      const figure = heading.querySelector('[aria-hidden="true"]')
      seen.push(
        figure === null
          ? heading.textContent
          : {
              isWhole:
                figure.getBoundingClientRect().right <=
                heading.getBoundingClientRect().right,
              share: Math.round(
                (Number.parseFloat(getComputedStyle(heading).fontSize) / 22) *
                  10,
              ),
            },
      )
    }

    expect(seen).toEqual([
      { isWhole: true, share: 10 },
      { isWhole: true, share: 8 },
      { isWhole: true, share: 6 },
      bar.headline,
    ])
  })

  it('cuts the words given for a figure that does not fit', async () => {
    await mounted('app-bar-fallback', {
      bar: {
        collapsedHeadline: 'US$ 1,234,567.89',
        collapsedHeadlineFallback: 'Overall it holds…',
        contentMaxInlineSize: 100,
        headline: 'Overall it holds US$ 1,234,567.89',
        subtitle: undefined,
      },
      content: 2000,
    })
    await scrollTo(700)
    const heading = headingInRow()

    expect(heading.firstElementChild?.textContent).toBe('Overall it holds…')
    expect(getComputedStyle(heading).fontSize).toBe('22px')
    expect(await nameInRow()).toBe('Overall it holds US$ 1,234,567.89')
  })

  it.each([
    { direction: LEFT_TO_RIGHT, id: 'app-bar-label', name: 'left to right' },
    {
      direction: RIGHT_TO_LEFT,
      id: 'app-bar-label-rtl',
      name: 'right to left',
    },
  ])(
    'draws a button as its icon, and leaves the headline’s room as it was, $name',
    async ({ direction, id }) => {
      await mountedAs(
        id,
        <View {...direction}>
          <Screen bar={LABELLED} content={2000} />
        </View>,
      )
      const action = elementOf('action')
      action.id = 'app-bar-action'
      action.focus({ preventScroll: true })
      const open = laidOut()
      expect(open.label).toBeGreaterThan(20)
      expect(open.button).toBeGreaterThan(open.height + open.label)

      await scrollTo(700)
      const collapsed = laidOut()

      expect(collapsed.button).toBeCloseTo(collapsed.height, 0)
      expect(collapsed.label).toBe(0)
      expect(collapsed.room).toEqual(open.room)
      expect(collapsed.end).toBeCloseTo(open.end, 0)
      expect(collapsed.gap).toBeGreaterThanOrEqual(0)
      expect(document.activeElement).toBe(action)
      expect(elementOf('action')).toBe(action)
      expect(await chromiumNameOf(action.id, 'id')).toBe('Add item')

      await scrollTo(0)
      expect(laidOut()).toEqual(open)
    },
  )

  it('shows the words of a component in the tooltip of its icon', async () => {
    await mounted('app-bar-label-tooltip', { bar: DRAWN, content: 2000 })
    await scrollTo(700)
    await userEvent.hover(elementOf('action'))

    await expect
      .poll(() =>
        [...document.querySelectorAll('[role="tooltip"], [dir]')].filter(
          (found) =>
            found.textContent === 'Add item' &&
            !elementOf('action').contains(found),
        ),
      )
      .not.toHaveLength(0)
    await userEvent.unhover(elementOf('action'))
  })

  it('leaves a button its icon where the row has no room for the label', async () => {
    await mounted('app-bar-label-plain', {
      bar: { contentMaxInlineSize: 150 },
      content: 2000,
    })
    const { foot } = measure()
    clear()

    await mounted('app-bar-label-tight', {
      bar: { contentMaxInlineSize: 150, trailing: LONG_ACTION },
      content: 2000,
    })

    expect(laidOut().label).toBe(0)
    expect(laidOut().button).toBeCloseTo(laidOut().height, 0)
    expect(measure().foot).toBe(foot)
  })

  it('follows the words of a headline that changes them itself', async () => {
    await mounted('app-bar-own-headline', {
      bar: { collapsedHeadline: 'Label', headline: <Counting /> },
      content: 2000,
    })
    await scrollTo(700)
    window.dispatchEvent(new Event('app-bar-count'))
    await frames(4)

    expect(await nameInRow()).toBe('A headline that holds 2')
  })

  it('shows the whole of a shortened headline while the focus is in it', async () => {
    await mounted('app-bar-short-link', {
      bar: {
        collapsedHeadline: 'Label',
        headline: <Link href="/headline">Headline</Link>,
        subtitle: undefined,
      },
      content: 2000,
    })
    await scrollTo(700)
    const row = headingInRow()
    const link = linkInRow()
    const whole = link.parentElement ?? link
    expect(row.textContent).toBe('LabelHeadline')
    expect(getComputedStyle(whole).clipPath).toBe('inset(50%)')

    link.focus()
    await frames(4)
    expect(document.activeElement).toBe(link)
    expect(row.textContent).toBe('Headline')
    expect(getComputedStyle(whole).clipPath).toBe('none')

    link.blur()
    await frames(4)
    expect(row.textContent).toBe('LabelHeadline')
    expect(getComputedStyle(whole).clipPath).toBe('inset(50%)')
  })

  it('scrolls a shortened headline to the link that takes the focus', async () => {
    await mounted('app-bar-long-link', {
      bar: {
        collapsedHeadline: 'Label',
        headline: (
          <>
            A headline that is long before it holds its{' '}
            <Link href="/headline">Link</Link>
          </>
        ),
      },
      content: 2000,
    })
    await scrollTo(700)
    const row = elementOf('app-bar-small')
    const line = row.querySelector('[role="heading"]')

    linkInRow().focus()
    await frames(4)
    const { left, right } = linkInRow().getBoundingClientRect()
    const box = row.getBoundingClientRect()
    expect(right - left).toBeGreaterThan(20)
    expect(left).toBeGreaterThanOrEqual(box.left - 1)
    expect(right).toBeLessThanOrEqual(box.right + 1)
    expect(line?.scrollLeft).toBeGreaterThan(0)

    linkInRow().blur()
    await frames(4)
    expect(line?.scrollLeft).toBe(0)
  })

  it('shortens the headline again when the link that had the focus goes', async () => {
    await mountedAs('app-bar-lost-link', <Unlinking />)
    await scrollTo(700)
    const row = headingInRow()
    linkInRow().focus()
    await frames(4)
    expect(row.textContent).toBe('Headline')

    window.dispatchEvent(new Event('app-bar-unlink'))
    await frames(4)
    expect(row.textContent).toBe('LabelPlain headline')
  })

  it('leaves the hidden headline out of a selection', async () => {
    await mounted('app-bar-selection', {
      bar: {
        collapsedHeadline: 'Label',
        headline: 'Headline',
        subtitle: undefined,
      },
      content: 2000,
    })
    await scrollTo(700)
    const selection = window.getSelection()
    selection?.selectAllChildren(elementOf('app-bar-small'))

    expect(selection?.toString().trim()).toBe('Label')
    selection?.removeAllRanges()
  })

  it('opens the scrolled story on scrolled content', async () => {
    await mountedAs('app-bar-scrolled', <CollapsingScrolled />)
    await frames(10)

    expect(elementOf('scroller').scrollTop).toBe(400)
  })

  it('does not scroll a screen whose content fits under it', async () => {
    await mounted('app-bar-fits', { content: SCREEN.height - EXPANDED })

    const scroller = elementOf('scroller')
    expect(scroller.scrollHeight).toBe(scroller.clientHeight)
  })

  it('collapses whole over content that only just overflows', async () => {
    await mounted('app-bar-short', { content: SCREEN.height - EXPANDED + 10 })

    await scrollTo(1000)

    expect(elementOf('scroller').scrollTop).toBe(EXPANDED - TOP_BAR)
    expect(measure()).toMatchObject({ content: TOP_BAR, foot: TOP_BAR })
  })

  it('says so once when a screen leaves it no room', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue()
    await mounted('app-bar-room', { content: 2000 })
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining('contentInset'),
    )

    await mounted('app-bar-no-room', { content: 2000, inset: false })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('contentInset'))
  })
})
