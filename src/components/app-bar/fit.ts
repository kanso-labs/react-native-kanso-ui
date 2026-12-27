import type { ComponentRef, RefObject } from 'react'
import type { HostInstance, LayoutChangeEvent, Text } from 'react-native'

import { useLayoutEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'

import { widthOf } from '../../press/width'

// Keeps the short headline of a collapsed bar whole in the one line it has,
// and says when that cannot be done, as kanso-ui's `useFigureRoom` does. Where
// it is wider than the room between the slots, its type gives up what it takes
// to fit, down to the smallest the bar allows. Where even that is too wide the
// bar shows other words, since a figure without its last digits reads as
// another figure and cut words still read as cut words. UIKit does both: a
// label shrinks to a smallest size (`adjustsFontSizeToFitWidth`,
// `minimumScaleFactor`), and a Back button too wide for its title takes
// another one (`UINavigationItem.BackButtonDisplayMode`).
//
// A copy of the words, out of sight and as wide as they are at their own size,
// is what is measured, whatever the line shows. So what is found depends on
// the room and the words alone, and one answer cannot undo the last.
//
// React Native's `adjustsFontSizeToFit` alone would do the first half, but it
// says neither how far it went, which the subtitle follows, nor that it
// stopped at `minimumFontScale` with the words still cut. The line has it as
// well, with no smallest size: words that change by themselves, or a window
// that turns, are laid out a frame before their new width is told, and it
// keeps them whole in that frame. React Native Web has no such prop, and a
// browser that rounds the width of each letter draws smaller type wider than
// its size says, so there the line is asked whether it cuts the words, before
// it is painted, and gives up a little more for as long as it does.

// A width of the room, and that of the labels it was read beside.
type Beside = { readonly labels: number; readonly width: number }

type Fit = {
  /** Whether the words do not fit at the smallest share. */
  readonly isTooWide: boolean
  readonly onWordsLayout: (event: LayoutChangeEvent) => void
  /** How much of its own size the line's type takes, 1 at the most. */
  readonly share: number
  /** The copy of the words. */
  readonly wordsRef: RefObject<ComponentRef<typeof Text> | null>
}

type FitOptions = {
  /** Whether there are words to fit at all. */
  readonly fits: boolean
  /** The smallest share of its size the type may take. */
  readonly least: number
  /** The room between the slots. */
  readonly room: Room
}

type Room = {
  /** Whether it is the room beside the labels there are now. */
  readonly isCurrent: boolean
  readonly onLayout: (event: LayoutChangeEvent) => void
  readonly view: RefObject<HostInstance | null>
  /** In dp, or 0 where nothing has said it. */
  readonly width: number
}

// What the words are kept clear of the end by, in dp, since a width measured
// before the first paint is a whole number.
const SPARE = 1

// The least of its size the type gives up at a time where the web's line still
// cuts the words.
const TRIM = 0.97

function besideOf(now: Beside, next: Beside): Beside {
  const width = settled(now.width, next.width)
  return width === now.width && next.labels === now.labels
    ? now
    : { labels: next.labels, width }
}

// A width that could not be asked for leaves the one a layout event told, and
// so does one that differs by no more than a whole number's rounding.
function settled(now: number, next: number): number {
  return next === 0 || Math.abs(now - next) <= 0.5 ? now : next
}

// How much of the short words the web's line shows, 1 where it cuts none of
// them or shows none, as while the focus is in the whole headline.
function shownOf(room: HostInstance | null): number {
  if (typeof HTMLElement === 'undefined' || !(room instanceof HTMLElement)) {
    return 1
  }
  const line = room.firstElementChild
  return line?.firstElementChild?.getAttribute('aria-hidden') === 'true' &&
    line.scrollWidth > line.clientWidth
    ? line.clientWidth / line.scrollWidth
    : 1
}

function useFit({ fits, least, room }: FitOptions): Fit {
  const wordsRef = useRef<ComponentRef<typeof Text>>(null)
  const [words, setWords] = useState<number>()

  // Measured as the bar is committed, before it is painted, where the platform
  // can, and by the layout event after.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change the width, and one that did not sets nothing
  useLayoutEffect(() => {
    if (fits) {
      const width = widthOf(wordsRef.current)
      setWords((now = 0) => settled(now, width))
    }
  })

  // What was given up on the web past what the widths say, for as long as they
  // are the same.
  const [trim, setTrim] = useState({ by: 1, room: 0, words: 0 })
  const trimmed = trim.room === room.width && trim.words === words ? trim.by : 1
  const share =
    trimmed *
    (room.width === 0 || words === undefined || words + SPARE <= room.width
      ? 1
      : Math.max(room.width - SPARE, 0) / words)

  // It ends, since below the smallest share the line shows other words.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change how the line is drawn
  useLayoutEffect(() => {
    const shown = fits && share >= least ? shownOf(room.view.current) : 1
    if (room.width > 0 && words !== undefined && shown < 1) {
      // oxlint-disable-next-line react/set-state-in-effect -- as above
      setTrim({
        by: trimmed * Math.min(shown, TRIM),
        room: room.width,
        words,
      })
    }
  })

  return {
    // Nothing is known on a server alone, where the web shows the headline
    // until its code runs, rather than a figure that may be cut.
    isTooWide:
      fits && (words === undefined ? Platform.OS === 'web' : share < least),
    onWordsLayout: ({ nativeEvent }) => {
      const { width } = nativeEvent.layout
      setWords((now = 0) => settled(now, width))
    },
    share: fits ? Math.min(Math.max(share, least), 1) : 1,
    wordsRef,
  }
}

/**
 * The width of the view between the slots. `labels` is how much of the slot
 * beside it the buttons' labels take, which the view is laid out without: a
 * width measured before the row knew of them says less than there is. Nothing
 * is read, and nothing renders for it, where `measures` is false.
 */
function useRoom(
  view: RefObject<HostInstance | null>,
  labels: number,
  measures: boolean,
): Room {
  const [room, setRoom] = useState<Beside>({ labels: 0, width: 0 })
  // What a layout event told while nobody asked, for a platform that cannot be
  // asked once somebody does.
  const told = useRef(0)

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- as the words' width
  useLayoutEffect(() => {
    if (measures) {
      const width = widthOf(view.current) || told.current
      // oxlint-disable-next-line react/set-state-in-effect -- as above
      setRoom((now) => (width === 0 ? now : besideOf(now, { labels, width })))
    }
  })

  return {
    isCurrent: room.labels === labels,
    onLayout: ({ nativeEvent }) => {
      const { width } = nativeEvent.layout
      told.current = width
      if (measures) {
        setRoom((now) => besideOf(now, { labels, width }))
      }
    },
    view,
    width: room.width,
  }
}

export { useFit, useRoom }
export type { Room }
